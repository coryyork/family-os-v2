import { Storage, File } from "@google-cloud/storage";
import { Response } from "express";
import { randomUUID } from "crypto";
import {
  ObjectAclPolicy,
  ObjectPermission,
  canAccessObject,
  getObjectAclPolicy,
  setObjectAclPolicy,
} from "./objectAcl";

const REPLIT_SIDECAR_ENDPOINT = "http://127.0.0.1:1106";

// The object storage client is used to interact with the object storage service.
export const objectStorageClient = new Storage({
  credentials: {
    audience: "replit",
    subject_token_type: "access_token",
    token_url: `${REPLIT_SIDECAR_ENDPOINT}/token`,
    type: "external_account",
    credential_source: {
      url: `${REPLIT_SIDECAR_ENDPOINT}/credential`,
      format: {
        type: "json",
        subject_token_field_name: "access_token",
      },
    },
    universe_domain: "googleapis.com",
  },
  projectId: "",
});

export class ObjectNotFoundError extends Error {
  constructor() {
    super("Object not found");
    this.name = "ObjectNotFoundError";
    Object.setPrototypeOf(this, ObjectNotFoundError.prototype);
  }
}

// The object storage service is used to interact with the object storage service.
export class ObjectStorageService {
  constructor() {}

  // Gets the public object search paths.
  getPublicObjectSearchPaths(): Array<string> {
    const pathsStr = process.env.PUBLIC_OBJECT_SEARCH_PATHS || "";
    const paths = Array.from(
      new Set(
        pathsStr
          .split(",")
          .map((path) => path.trim())
          .filter((path) => path.length > 0)
      )
    );
    if (paths.length === 0) {
      // Return empty array instead of throwing error to make configuration optional
      console.warn(
        "PUBLIC_OBJECT_SEARCH_PATHS not set. Object storage features will be unavailable. " +
          "Create a bucket in 'Object Storage' tool and set PUBLIC_OBJECT_SEARCH_PATHS env var (comma-separated paths)."
      );
      return [];
    }
    return paths;
  }

  // Gets the private object directory.
  getPrivateObjectDir(): string | null {
    const dir = process.env.PRIVATE_OBJECT_DIR || "";
    if (!dir) {
      // Return null instead of throwing error to make configuration optional
      console.warn(
        "PRIVATE_OBJECT_DIR not set. Object storage features will be unavailable. " +
          "Create a bucket in 'Object Storage' tool and set PRIVATE_OBJECT_DIR env var."
      );
      return null;
    }
    return dir;
  }

  // Search for a public object from the search paths.
  async searchPublicObject(filePath: string): Promise<File | null> {
    const searchPaths = this.getPublicObjectSearchPaths();
    
    // Return null if no search paths are configured
    if (searchPaths.length === 0) {
      return null;
    }
    
    for (const searchPath of searchPaths) {
      const fullPath = `${searchPath}/${filePath}`;

      // Full path format: /<bucket_name>/<object_name>
      const { bucketName, objectName } = parseObjectPath(fullPath);
      const bucket = objectStorageClient.bucket(bucketName);
      const file = bucket.file(objectName);

      // Check if file exists
      const [exists] = await file.exists();
      if (exists) {
        return file;
      }
    }

    return null;
  }

  // Downloads an object to the response.
  //
  // Streams the file directly from GCS to the HTTP response without buffering
  // the body in memory. Supports single-range HTTP Range requests (206 Partial
  // Content) so browsers can seek into large videos / PDFs, and tears down the
  // upstream GCS read stream if the client disconnects mid-transfer.
  async downloadObject(file: File, res: Response, cacheTtlSec: number = 3600) {
    try {
      const [metadata] = await file.getMetadata();
      const aclPolicy = await getObjectAclPolicy(file);
      const isPublic = aclPolicy?.visibility === "public";

      const totalSize =
        typeof metadata.size === "string"
          ? parseInt(metadata.size, 10)
          : (metadata.size as number | undefined);

      const contentType = metadata.contentType || "application/octet-stream";
      const cacheControl = `${isPublic ? "public" : "private"}, max-age=${cacheTtlSec}`;

      res.setHeader("Content-Type", contentType);
      res.setHeader("Cache-Control", cacheControl);
      res.setHeader("Accept-Ranges", "bytes");

      // Parse an optional single Range request (bytes=start-end).
      let start: number | undefined;
      let end: number | undefined;
      const rangeHeader = (res.req as any)?.headers?.range as string | undefined;
      if (
        rangeHeader &&
        typeof totalSize === "number" &&
        Number.isFinite(totalSize) &&
        totalSize > 0
      ) {
        const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
        if (match) {
          const rawStart = match[1];
          const rawEnd = match[2];
          if (rawStart === "" && rawEnd !== "") {
            // Suffix range: bytes=-N -> last N bytes
            const suffix = parseInt(rawEnd, 10);
            if (Number.isFinite(suffix) && suffix > 0) {
              start = Math.max(0, totalSize - suffix);
              end = totalSize - 1;
            }
          } else if (rawStart !== "") {
            const s = parseInt(rawStart, 10);
            const e = rawEnd === "" ? totalSize - 1 : parseInt(rawEnd, 10);
            if (Number.isFinite(s) && Number.isFinite(e) && s <= e && s < totalSize) {
              start = s;
              end = Math.min(e, totalSize - 1);
            }
          }

          if (start === undefined || end === undefined) {
            res.status(416).setHeader("Content-Range", `bytes */${totalSize}`);
            return res.end();
          }
        }
      }

      if (start !== undefined && end !== undefined) {
        res.status(206);
        res.setHeader("Content-Range", `bytes ${start}-${end}/${totalSize}`);
        res.setHeader("Content-Length", String(end - start + 1));
      } else if (typeof totalSize === "number" && Number.isFinite(totalSize)) {
        res.setHeader("Content-Length", String(totalSize));
      }

      const stream =
        start !== undefined && end !== undefined
          ? file.createReadStream({ start, end })
          : file.createReadStream();

      // If the client disconnects, tear down the upstream stream so we don't
      // keep pulling bytes from GCS for a request nobody is reading.
      const cleanup = () => {
        if (!stream.destroyed) {
          stream.destroy();
        }
      };
      res.on("close", cleanup);

      stream.on("error", (err: any) => {
        console.error("Stream error:", err);
        if (!res.headersSent) {
          res.status(500).json({ error: "Error streaming file" });
        } else {
          res.destroy(err);
        }
      });

      stream.pipe(res);
    } catch (error) {
      console.error("Error downloading file:", error);
      if (!res.headersSent) {
        res.status(500).json({ error: "Error downloading file" });
      }
    }
  }

  // Gets the upload URL for an object entity.
  async getObjectEntityUploadURL(): Promise<string> {
    const privateObjectDir = this.getPrivateObjectDir();
    if (!privateObjectDir) {
      throw new Error(
        "Object storage not configured. PRIVATE_OBJECT_DIR environment variable is required for uploads."
      );
    }

    const objectId = randomUUID();
    const fullPath = `${privateObjectDir}/uploads/${objectId}`;

    const { bucketName, objectName } = parseObjectPath(fullPath);

    // Sign URL for PUT method with TTL
    return signObjectURL({
      bucketName,
      objectName,
      method: "PUT",
      ttlSec: 900,
    });
  }

  // Gets the object entity file from the object path.
  async getObjectEntityFile(objectPath: string): Promise<File> {
    if (!objectPath.startsWith("/objects/")) {
      throw new ObjectNotFoundError();
    }

    const parts = objectPath.slice(1).split("/");
    if (parts.length < 2) {
      throw new ObjectNotFoundError();
    }

    const entityId = parts.slice(1).join("/");
    let entityDir = this.getPrivateObjectDir();
    if (!entityDir) {
      throw new Error(
        "Object storage not configured. PRIVATE_OBJECT_DIR environment variable is required to access objects."
      );
    }
    if (!entityDir.endsWith("/")) {
      entityDir = `${entityDir}/`;
    }
    const objectEntityPath = `${entityDir}${entityId}`;
    const { bucketName, objectName } = parseObjectPath(objectEntityPath);
    const bucket = objectStorageClient.bucket(bucketName);
    const objectFile = bucket.file(objectName);
    const [exists] = await objectFile.exists();
    if (!exists) {
      throw new ObjectNotFoundError();
    }
    return objectFile;
  }

  normalizeObjectEntityPath(
    rawPath: string,
  ): string {
    if (!rawPath.startsWith("https://storage.googleapis.com/")) {
      return rawPath;
    }
  
    // Extract the path from the URL by removing query parameters and domain
    const url = new URL(rawPath);
    const rawObjectPath = url.pathname;
  
    let objectEntityDir = this.getPrivateObjectDir();
    if (!objectEntityDir) {
      // If private object directory is not configured, return the path as-is
      return rawObjectPath;
    }
    if (!objectEntityDir.endsWith("/")) {
      objectEntityDir = `${objectEntityDir}/`;
    }
  
    if (!rawObjectPath.startsWith(objectEntityDir)) {
      return rawObjectPath;
    }
  
    // Extract the entity ID from the path
    const entityId = rawObjectPath.slice(objectEntityDir.length);
    return `/objects/${entityId}`;
  }

  // Tries to set the ACL policy for the object entity and return the normalized path.
  // SECURITY: Refuses to reassign ownership if object is already owned by another user.
  async trySetObjectEntityAclPolicy(
    rawPath: string,
    aclPolicy: ObjectAclPolicy
  ): Promise<string> {
    const normalizedPath = this.normalizeObjectEntityPath(rawPath);
    if (!normalizedPath.startsWith("/")) {
      return normalizedPath;
    }

    const objectFile = await this.getObjectEntityFile(normalizedPath);
    
    // SECURITY: Check if object already has an owner and prevent reassignment to different user
    const existingPolicy = await getObjectAclPolicy(objectFile);
    if (existingPolicy?.owner && existingPolicy.owner !== aclPolicy.owner) {
      throw new Error("Cannot reassign ownership of an object already owned by another user");
    }
    
    await setObjectAclPolicy(objectFile, aclPolicy);
    return normalizedPath;
  }

  // Checks if the user can access the object entity.
  async canAccessObjectEntity({
    userId,
    objectFile,
    requestedPermission,
  }: {
    userId?: string;
    objectFile: File;
    requestedPermission?: ObjectPermission;
  }): Promise<boolean> {
    return canAccessObject({
      userId,
      objectFile,
      requestedPermission: requestedPermission ?? ObjectPermission.READ,
    });
  }

  // Deletes an object entity from storage.
  async deleteObjectEntity(normalizedPath: string): Promise<void> {
    try {
      const objectFile = await this.getObjectEntityFile(normalizedPath);
      await objectFile.delete();
    } catch (error) {
      // If object not found, consider it already deleted
      if (error instanceof ObjectNotFoundError) {
        return;
      }
      throw error;
    }
  }

  // Gets a signed download URL for an object entity.
  async getSignedDownloadURL(objectPath: string, ttlSec: number = 3600): Promise<string> {
    // Convert /objects/... path to full bucket path (similar to getObjectEntityFile)
    let fullPath = objectPath;
    if (objectPath.startsWith("/objects/")) {
      const parts = objectPath.slice(1).split("/");
      if (parts.length >= 2) {
        const entityId = parts.slice(1).join("/");
        let entityDir = this.getPrivateObjectDir();
        if (!entityDir) {
          throw new Error(
            "Object storage not configured. PRIVATE_OBJECT_DIR environment variable is required to access objects."
          );
        }
        if (!entityDir.endsWith("/")) {
          entityDir = `${entityDir}/`;
        }
        fullPath = `${entityDir}${entityId}`;
      }
    }
    
    const { bucketName, objectName } = parseObjectPath(fullPath);
    return signObjectURL({
      bucketName,
      objectName,
      method: "GET",
      ttlSec,
    });
  }
}

function parseObjectPath(path: string): {
  bucketName: string;
  objectName: string;
} {
  if (!path.startsWith("/")) {
    path = `/${path}`;
  }
  const pathParts = path.split("/");
  if (pathParts.length < 3) {
    throw new Error("Invalid path: must contain at least a bucket name");
  }

  const bucketName = pathParts[1];
  const objectName = pathParts.slice(2).join("/");

  return {
    bucketName,
    objectName,
  };
}

async function signObjectURL({
  bucketName,
  objectName,
  method,
  ttlSec,
}: {
  bucketName: string;
  objectName: string;
  method: "GET" | "PUT" | "DELETE" | "HEAD";
  ttlSec: number;
}): Promise<string> {
  const request = {
    bucket_name: bucketName,
    object_name: objectName,
    method,
    expires_at: new Date(Date.now() + ttlSec * 1000).toISOString(),
  };
  const response = await fetch(
    `${REPLIT_SIDECAR_ENDPOINT}/object-storage/signed-object-url`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(request),
    }
  );
  if (!response.ok) {
    throw new Error(
      `Failed to sign object URL, errorcode: ${response.status}, ` +
        `make sure you're running on Replit`
    );
  }

  const { signed_url: signedURL } = await response.json();
  return signedURL;
}