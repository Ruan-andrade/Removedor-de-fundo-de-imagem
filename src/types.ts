export interface BatchFile {
  id: string;
  file: File;
  name: string;
  size: number;
  originalUrl: string;
  processedUrl?: string;
  processedBlob?: Blob;
  status: 'pending' | 'processing' | 'saving_drive' | 'completed' | 'failed';
  progress: number;
  error?: string;
  driveUrl?: string;
}

export type ExportFormat = 'png' | 'webp';

export interface DriveFileItem {
  id: string;
  name: string;
  webViewLink: string;
  thumbnailLink?: string;
  mimeType: string;
  createdTime: string;
  size?: string;
}
