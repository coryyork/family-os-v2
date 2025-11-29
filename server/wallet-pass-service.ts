import { PKPass } from "passkit-generator";
import { randomBytes } from "crypto";
import path from "path";
import fs from "fs";
import { storage } from "./storage";

interface PassData {
  userId: string;
  userName: string;
  userEmail: string;
  stats?: {
    openTodos: number;
    openIssues: number;
    activeGoals: number;
  };
  existingSerialNumber?: string;
  existingAuthToken?: string;
}

interface WalletPassConfig {
  passTypeIdentifier: string;
  teamIdentifier: string;
  organizationName: string;
  webServiceURL: string;
  signerCert: string;
  signerKey: string;
  signerKeyPassphrase: string;
  wwdr: string;
}

function getConfig(): WalletPassConfig | null {
  const passTypeIdentifier = process.env.APPLE_PASS_TYPE_IDENTIFIER;
  const teamIdentifier = process.env.APPLE_TEAM_ID;
  const signerCert = process.env.APPLE_PASS_CERTIFICATE;
  const signerKey = process.env.APPLE_PASS_PRIVATE_KEY;
  const signerKeyPassphrase = process.env.APPLE_PASS_KEY_PASSPHRASE || "";
  const wwdr = process.env.APPLE_WWDR_CERTIFICATE;
  
  if (!passTypeIdentifier || !teamIdentifier || !signerCert || !signerKey || !wwdr) {
    return null;
  }
  
  const protocol = process.env.NODE_ENV === 'production' ? 'https' : 'https';
  const host = process.env.REPLIT_DEV_DOMAIN || process.env.REPLIT_DOMAINS?.split(',')[0] || 'localhost:5000';
  const webServiceURL = `${protocol}://${host}`;
  
  return {
    passTypeIdentifier,
    teamIdentifier,
    organizationName: "Day Zero",
    webServiceURL,
    signerCert,
    signerKey,
    signerKeyPassphrase,
    wwdr,
  };
}

export function isWalletPassConfigured(): boolean {
  return getConfig() !== null;
}

export async function generateWalletPass(data: PassData): Promise<{ buffer: Buffer; serialNumber: string; authToken: string } | null> {
  const config = getConfig();
  if (!config) {
    console.log("Apple Wallet pass not configured - missing required environment variables");
    return null;
  }
  
  const serialNumber = data.existingSerialNumber || `dayzero-${data.userId}-${Date.now()}`;
  const authenticationToken = data.existingAuthToken || randomBytes(32).toString('hex');
  
  try {
    const pass = new PKPass({}, {
      wwdr: config.wwdr,
      signerCert: config.signerCert,
      signerKey: config.signerKey,
      signerKeyPassphrase: config.signerKeyPassphrase,
    }, {
      serialNumber,
      passTypeIdentifier: config.passTypeIdentifier,
      teamIdentifier: config.teamIdentifier,
      organizationName: config.organizationName,
      description: "Day Zero Productivity Pass",
      logoText: "Day Zero",
      foregroundColor: "rgb(255, 255, 255)",
      backgroundColor: "rgb(79, 70, 229)",
      labelColor: "rgb(200, 200, 220)",
      webServiceURL: config.webServiceURL,
      authenticationToken,
    });
    
    pass.type = "generic";
    
    pass.primaryFields.push({
      key: "name",
      label: "MEMBER",
      value: data.userName,
    });
    
    pass.secondaryFields.push({
      key: "email",
      label: "EMAIL",
      value: data.userEmail,
    });
    
    if (data.stats) {
      pass.auxiliaryFields.push({
        key: "todos",
        label: "OPEN TODOS",
        value: data.stats.openTodos.toString(),
      });
      
      pass.auxiliaryFields.push({
        key: "issues",
        label: "OPEN ISSUES",
        value: data.stats.openIssues.toString(),
      });
      
      pass.auxiliaryFields.push({
        key: "goals",
        label: "ACTIVE GOALS",
        value: data.stats.activeGoals.toString(),
      });
    }
    
    pass.backFields.push({
      key: "app",
      label: "Day Zero",
      value: "Your productivity companion. Stay on track with todos, goals, and team collaboration.",
    });
    
    pass.backFields.push({
      key: "notifications",
      label: "Notifications",
      value: "You'll receive alerts when:\n• Someone tags you in a comment\n• A todo is created for you\n• A todo is due today",
    });
    
    pass.setBarcodes({
      message: data.userId,
      format: "PKBarcodeFormatQR",
      messageEncoding: "iso-8859-1",
      altText: data.userName,
    });
    
    const iconBase64 = generateSimpleIcon();
    pass.addBuffer("icon.png", Buffer.from(iconBase64, 'base64'));
    pass.addBuffer("icon@2x.png", Buffer.from(iconBase64, 'base64'));
    
    const buffer = pass.getAsBuffer();
    
    return {
      buffer,
      serialNumber,
      authToken: authenticationToken,
    };
  } catch (error) {
    console.error("Error generating wallet pass:", error);
    throw new Error(`Failed to generate wallet pass: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

export async function generateUpdatedPass(serialNumber: string, passTypeIdentifier: string): Promise<Buffer | null> {
  const config = getConfig();
  if (!config) {
    console.log("Wallet pass not configured for update");
    return null;
  }
  
  const registrations = await storage.getWalletPassRegistrationsBySerial(passTypeIdentifier, serialNumber);
  if (registrations.length === 0) {
    console.log(`No registration found for serial ${serialNumber}`);
    return null;
  }
  
  const registration = registrations[0];
  const user = await storage.getUser(registration.userId);
  if (!user) {
    console.log(`User not found for registration ${registration.id}`);
    return null;
  }
  
  const stats = await storage.getUserStats(user.id);
  
  try {
    const result = await generateWalletPass({
      userId: user.id,
      userName: user.name,
      userEmail: user.username,
      stats: {
        openTodos: stats.totalTodos - stats.completedTodos,
        openIssues: stats.openIssues,
        activeGoals: 0,
      },
      existingSerialNumber: registration.serialNumber,
      existingAuthToken: registration.authenticationToken,
    });
    
    return result?.buffer || null;
  } catch (error) {
    console.error("Error generating updated pass:", error);
    return null;
  }
}

function generateSimpleIcon(): string {
  return "iVBORw0KGgoAAAANSUhEUgAAAFoAAABaCAYAAAA4qEECAAAACXBIWXMAAAsTAAALEwEAmpwYAAAFF0lEQVR4nO2dW4hVVRjHf2pqmplZVmZlF7uYXeyilVlZUUZF3SjqIegiiIgeoiJ6iHoJukhRRBdKKLqRUERFRBRRJJVRUVlZWZlZaZnZ1Uzb+YYvtvvMOefsddbaa+39/WCYc/ZZ6/ut/z5r77XXWguCIAiCIAiCIAiCIAiCIAiyZjxwO/AisBLYCPwG7AZ2AR8DjwNTgP4e2+g0I4FbgTeAH4Dd/PdS+gm4D7gEGOSxvY4wFngMWAf8Se2LuBt4GRgHDPHYdnMZBDwMbAT+ovZF/BV4GhhnHpLJYDpwL7AU+IraF/En8CZwjU0nDvgFOAp8BPwB/IOsZStwBjDQQ5u95DRgDvAR8ANSn7SsCZwJDPHYZrM5E/gA+B2pT0rWaGBwE+zUlCGG0xr7SgvjZGAO8ANSn5TsPHZQ9i8ySN2fAv9t7pNaDwIrPLbZbAYbm/IyVfO9h/xXwD3AFOAA80g9C2xq7CstjAHm8t3D7F+s1CclW2hONPfP1nOZM9TcP1vPZc4O4CqPbTabo4B1wA7KdxmxAjjWZYOdJAKuA3YC/1C+y8gMYLDD9pqJNmYtArZTvsvIDNdKdoUIN/uF8l1GkuC6wRbSeS8d/9fCn8h+M5Duf4A7ke6NluXSpeLZE0xj9vn+A7gT6S5PG3K1kTuR7vNcNNgFIsJNy0jtKu/7EuzIx0h3ucUj1SZ8oWJH6r3kBj/eDpf/A9yJdJe7bLALRIRbCekOYpcPSLd9LcjVRu5Eus8LbbALRIRbCenuV/FIg1Qi8XeEmwjx9nCbu10YEaH2kXgD8C3+EBFqH4k3Ej5EqP0k3kD4EKH2g7gBkCLLSESkU6STgPclWcZLpJOAtxzIHJTxPuAKHxY7iYj0EuHGEWYY5BLpJOAtz5Y7iYhQ+0m8kfAhItwkSPc/JllX+rjpKEOTJFSsf4T3h0rFNJGmJLgK+NJDhZFWIH0gXEGsNfJ93WCbTCLd5YFGx+y0idQ2kf7P8wI/LM4Y0h+yNeBeYXZaRKRDhBsc4WblLBHhJuH2EBRWRLjFETYdqeNC+s9KIiI9RLjBEaZCsN6XYRGRHuV/h+NxHKdxNRa24NWBFZFu4oQbzY3DSNSL6L/2xIVxCPhCWESkFWltDxRGRLpIEKb3kP1D+r8VRzovJdzoeXlUmJXG4bTkIfw8C9dJEZHuCK1T+JVJROxsYgO+kMKKiLRCGvEi0q28FWskxGqjNhIc4f1h8nG3bC0h0iNsmONDqzWSnhHR4J5IZ2OT8IGIsHQQ2u/Tnf1DYZFE4lXYv9ZxuI6FEe4Qoa3t9Y5gYUU6CLuE50dn1hHRYQVxhAmPLOxLNToi0gkSbn+7kP6ykkgtJdzkeSmMSB+EJJT7LRDW/kSkE4QbJ9aG4/nQ30ekEySqq03Hc72tIyKdJNx0xD1CqzUiuqoJN9Ky2jfCqzWiOiPhdDJudZUhxHDCrYWkMCLSCmk4K90+Id1oHO0bJUSkM4QbL3gVf4eQhEhnCbeeVOs8t/+zIdZ5QqKFBEcpfndeGFE0Xwg3epZLh6vkq4twh5c7iJyKCANm4u9x4V4h8cLHu/hD+gHhJv2LdHp2CW1RMF2FRGxHuP0xUX1E/G8t3P9+hBt/pPtxmj9EuOHxuE1p+2ciIvxSwiXcfoHH5S8RbuJTpJNGJ/4Ar3gmHRPU0b0AAAAASUVORK5CYII=";
}

export async function sendPassUpdateNotification(userId: string): Promise<boolean> {
  const registrations = await storage.getWalletPassRegistrationsByUser(userId);
  if (registrations.length === 0) {
    console.log(`No wallet registrations found for user ${userId}`);
    return false;
  }
  
  const keyPath = process.env.APPLE_APNS_KEY_PATH;
  const keyId = process.env.APPLE_APNS_KEY_ID;
  const teamId = process.env.APPLE_TEAM_ID;
  const passTypeIdentifier = process.env.APPLE_PASS_TYPE_IDENTIFIER;
  
  if (!keyPath || !keyId || !teamId || !passTypeIdentifier) {
    console.log("APNs not configured - missing environment variables");
    return false;
  }
  
  try {
    const apn = await import('@parse/node-apn');
    
    const options = {
      token: {
        key: keyPath,
        keyId: keyId,
        teamId: teamId,
      },
      production: process.env.NODE_ENV === 'production',
    };
    
    const apnProvider = new apn.Provider(options);
    let successCount = 0;
    
    for (const registration of registrations) {
      try {
        const notification = new apn.Notification();
        notification.payload = {};
        notification.topic = passTypeIdentifier;
        
        const result = await apnProvider.send(notification, registration.pushToken);
        
        if (result.failed.length === 0) {
          console.log(`Sent pass update notification to device ${registration.deviceLibraryIdentifier}`);
          
          await storage.updateWalletPassRegistrationTag(
            registration.serialNumber,
            registration.passTypeIdentifier,
            Math.floor(Date.now() / 1000).toString()
          );
          successCount++;
        } else {
          console.error(`Failed to send to device ${registration.deviceLibraryIdentifier}:`, result.failed);
        }
      } catch (err) {
        console.error(`Error sending notification to device ${registration.deviceLibraryIdentifier}:`, err);
      }
    }
    
    apnProvider.shutdown();
    return successCount > 0;
  } catch (error) {
    console.error("Error initializing APNs provider:", error);
    return false;
  }
}

export function getPassTypeIdentifier(): string | undefined {
  return process.env.APPLE_PASS_TYPE_IDENTIFIER;
}
