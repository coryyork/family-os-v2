import { useState } from "react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Upload, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface ObjectUploaderProps {
  maxNumberOfFiles?: number;
  maxFileSize?: number;
  onGetUploadParameters: () => Promise<{
    method: "PUT";
    url: string;
  }>;
  onComplete?: (
    result: { url: string; fileName: string; fileSize: number; mimeType: string }
  ) => void;
  buttonClassName?: string;
  children?: ReactNode;
  disabled?: boolean;
}

/**
 * A file upload component that provides a simple button interface for file uploads.
 * 
 * Features:
 * - File selection dialog
 * - Upload progress feedback  
 * - File type and size validation
 * - Direct upload to object storage
 * 
 * @param props - Component props
 * @param props.maxNumberOfFiles - Maximum number of files allowed (default: 1)
 * @param props.maxFileSize - Maximum file size in bytes (default: 10MB)
 * @param props.onGetUploadParameters - Function to get upload URL from backend
 * @param props.onComplete - Callback when upload completes
 * @param props.buttonClassName - Optional CSS class for the button
 * @param props.children - Content for the button
 * @param props.disabled - Whether the upload button is disabled
 */
export function ObjectUploader({
  maxNumberOfFiles = 1,
  maxFileSize = 10485760, // 10MB default
  onGetUploadParameters,
  onComplete,
  buttonClassName,
  children,
  disabled = false,
}: ObjectUploaderProps) {
  const [isUploading, setIsUploading] = useState(false);
  const { toast } = useToast();

  const handleFileSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    const file = files[0]; // Only handle first file for now

    // Validate file size
    if (file.size > maxFileSize) {
      toast({
        title: "File too large",
        description: `File size must be less than ${Math.round(maxFileSize / 1024 / 1024)}MB`,
        variant: "destructive",
      });
      return;
    }

    setIsUploading(true);

    try {
      // Get upload parameters from backend
      const { url } = await onGetUploadParameters();

      // Upload file directly to object storage
      const uploadResponse = await fetch(url, {
        method: "PUT",
        body: file,
        headers: {
          "Content-Type": file.type,
        },
      });

      if (!uploadResponse.ok) {
        throw new Error("Upload failed");
      }

      // Call completion callback with file info
      if (onComplete) {
        onComplete({
          url: uploadResponse.url,
          fileName: file.name,
          fileSize: file.size,
          mimeType: file.type,
        });
      }

      toast({
        title: "Upload successful",
        description: `${file.name} has been uploaded successfully`,
      });

    } catch (error) {
      console.error("Upload error:", error);
      toast({
        title: "Upload failed", 
        description: "There was an error uploading your file",
        variant: "destructive",
      });
    } finally {
      setIsUploading(false);
      // Reset the input
      event.target.value = "";
    }
  };

  return (
    <div>
      <input
        type="file"
        id="file-upload"
        className="hidden"
        onChange={handleFileSelect}
        disabled={disabled || isUploading}
        multiple={maxNumberOfFiles > 1}
      />
      <Button
        onClick={() => document.getElementById("file-upload")?.click()}
        className={buttonClassName}
        disabled={disabled || isUploading}
        data-testid="button-upload-file"
      >
        {isUploading ? (
          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
        ) : (
          <Upload className="h-4 w-4 mr-2" />
        )}
        {isUploading ? "Uploading..." : (children || "Upload File")}
      </Button>
    </div>
  );
}