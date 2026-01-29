import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Download, X, FileText, FileSpreadsheet, File } from "lucide-react";

interface FilePreviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  file: {
    fileName: string;
    originalFileName?: string;
    objectPath: string;
    mimeType?: string;
    fileSize?: number;
  } | null;
}

export function FilePreviewDialog({
  open,
  onOpenChange,
  file,
}: FilePreviewDialogProps) {
  const [imageError, setImageError] = useState(false);

  // Normalize the file URL - some paths already have /objects prefix, some don't
  const objectPath = file?.objectPath || "";
  const fileUrl = objectPath.startsWith("/objects") ? objectPath : `/objects${objectPath}`;
  const displayName = file?.originalFileName || file?.fileName || "";
  const mimeType = file?.mimeType || "";
  const isImage = mimeType.startsWith("image/");
  const isPdf = mimeType === "application/pdf";

  const handleDownload = () => {
    if (!file) return;
    const link = document.createElement("a");
    link.href = fileUrl;
    link.download = displayName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const formatFileSize = (bytes?: number) => {
    if (!bytes) return "";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const getFileIcon = () => {
    if (isImage) return <FileText className="h-16 w-16 text-gray-400" />;
    if (isPdf) return <FileText className="h-16 w-16 text-red-500" />;
    if (mimeType.includes("spreadsheet") || mimeType.includes("excel")) {
      return <FileSpreadsheet className="h-16 w-16 text-green-500" />;
    }
    return <File className="h-16 w-16 text-gray-400" />;
  };

  // Always render Dialog so it can control open/close state properly
  return (
    <Dialog open={open && !!file} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] p-0 overflow-hidden">
        <DialogHeader className="p-4 border-b flex flex-row items-center justify-between">
          <div className="flex-1 min-w-0 pr-4">
            <DialogTitle className="truncate text-sm font-medium">
              {displayName}
            </DialogTitle>
            {file?.fileSize && (
              <p className="text-xs text-muted-foreground mt-1">
                {formatFileSize(file.fileSize)}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleDownload}
              className="gap-2"
            >
              <Download className="h-4 w-4" />
              Download
            </Button>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-auto p-4 flex items-center justify-center min-h-[300px] max-h-[calc(90vh-100px)] bg-gray-50 dark:bg-gray-900">
          {isImage && !imageError ? (
            <img
              src={fileUrl}
              alt={displayName}
              className="max-w-full max-h-full object-contain"
              onError={() => setImageError(true)}
            />
          ) : isPdf ? (
            <iframe
              src={fileUrl}
              className="w-full h-[70vh]"
              title={displayName}
            />
          ) : (
            <div className="text-center">
              {getFileIcon()}
              <p className="mt-4 text-sm text-muted-foreground">
                Preview not available for this file type
              </p>
              <Button
                variant="default"
                size="sm"
                onClick={handleDownload}
                className="mt-4 gap-2"
              >
                <Download className="h-4 w-4" />
                Download File
              </Button>
            </div>
          )}
          {imageError && (
            <div className="text-center">
              <FileText className="h-16 w-16 text-gray-400 mx-auto" />
              <p className="mt-4 text-sm text-muted-foreground">
                Unable to load preview
              </p>
              <Button
                variant="default"
                size="sm"
                onClick={handleDownload}
                className="mt-4 gap-2"
              >
                <Download className="h-4 w-4" />
                Download File
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
