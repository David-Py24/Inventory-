export {};

declare global {
  interface Window {
    tallyLedger?: {
      platform: 'desktop';
      getAppVersion(): Promise<string>;
      openExternal: (url: string) => Promise<{ ok: boolean }>;
      drive: {
        status(workspaceId: string): Promise<{ configured: boolean; connected: boolean; email: string }>;
        connect(workspaceId: string): Promise<{ connected: boolean; email: string }>;
        disconnect(workspaceId: string): Promise<{ disconnected: boolean }>;
        upload(payload: { workspaceId: string; accountName: string; schemaVersion: number; exportedAt: string; bytes: Uint8Array }): Promise<{ id: string; name: string; modifiedTime: string }>;
        list(workspaceId: string): Promise<Array<{ id: string; name: string; size: string; modifiedTime: string; appProperties?: Record<string, string> }>>;
        download(payload: { workspaceId: string; fileId: string }): Promise<{ bytes: Uint8Array; fileId: string; sourceWorkspaceId: string; schemaVersion: number }>;
      };
      salesNotebook: {
        ensureFolder(payload: { code: string; title: string }): Promise<{ folderPath: string }>;
        saveArtifact(payload: { code: string; title: string; filename: string; bytes: Uint8Array }): Promise<{ path: string }>;
      };
    };
  }
}
