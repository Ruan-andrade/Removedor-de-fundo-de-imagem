import React, { useState, useEffect, useRef } from 'react';
import { 
  Upload, 
  Image as ImageIcon, 
  Play, 
  Trash2, 
  Download, 
  FileArchive, 
  Loader2, 
  Cloud, 
  LogOut, 
  HardDrive, 
  Sparkles, 
  FolderCheck,
  Check, 
  ExternalLink, 
  AlertCircle,
  Clock,
  CheckCircle2,
  FileSpreadsheet,
  Settings,
  HelpCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import JSZip from 'jszip';
import { removeBackground } from '@imgly/background-removal';

import { BatchFile, ExportFormat, DriveFileItem } from './types';
import { 
  initAuth, 
  googleSignIn, 
  logoutUser, 
  getOrCreateFolder, 
  uploadFileToDrive, 
  listDriveFolderFiles,
  getCachedToken 
} from './lib/firebase';
import FileListItem from './components/FileListItem';
import ImageComparisonSlider from './components/ImageComparisonSlider';

export default function App() {
  // Files queue
  const [files, setFiles] = useState<BatchFile[]>([]);
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);
  
  // Settings
  const [exportFormat, setExportFormat] = useState<ExportFormat>('png');
  const [autoSaveToDrive, setAutoSaveToDrive] = useState<boolean>(true);
  const [isProcessingAll, setIsProcessingAll] = useState<boolean>(false);
  const [isDownloadingZip, setIsDownloadingZip] = useState<boolean>(false);

  // Auth & Cloud State
  const [user, setUser] = useState<any>(null);
  const [token, setToken] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState<boolean>(true);
  const [isCheckingAuth, setIsCheckingAuth] = useState<boolean>(true);
  const [isLoggingIn, setIsLoggingIn] = useState<boolean>(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isGuestMode, setIsGuestMode] = useState<boolean>(false);
  const [driveFolderId, setDriveFolderId] = useState<string | null>(null);
  const [driveFiles, setDriveFiles] = useState<DriveFileItem[]>([]);
  const [isFetchingDriveFiles, setIsFetchingDriveFiles] = useState<boolean>(false);
  
  // Progress tracking
  const [modelLoadingText, setModelLoadingText] = useState<string>('');
  const [dragActive, setDragActive] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Initialize auth state on load
  useEffect(() => {
    const unsubscribe = initAuth(
      async (firebaseUser, cachedToken) => {
        setUser(firebaseUser);
        setToken(cachedToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
        try {
          const folderId = await getOrCreateFolder(cachedToken);
          setDriveFolderId(folderId);
          fetchDriveFiles(cachedToken, folderId);
        } catch (err) {
          console.error('Erro ao inicializar pasta do Drive:', err);
        }
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return () => unsubscribe();
  }, []);

  // Fetch recently saved files from Google Drive
  const fetchDriveFiles = async (authToken: string, folderId: string) => {
    setIsFetchingDriveFiles(true);
    try {
      const items = await listDriveFolderFiles(authToken, folderId);
      setDriveFiles(items);
    } catch (err) {
      console.error('Erro ao buscar arquivos:', err);
    } finally {
      setIsFetchingDriveFiles(false);
    }
  };

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setLoginError(null);
    try {
      const res = await googleSignIn();
      if (res) {
        setToken(res.accessToken);
        setUser(res.user);
        setNeedsAuth(false);
        setIsGuestMode(false);
        try {
          const folderId = await getOrCreateFolder(res.accessToken);
          setDriveFolderId(folderId);
          fetchDriveFiles(res.accessToken, folderId);
        } catch (folderErr) {
          console.error('Erro ao acessar pasta do Drive:', folderErr);
        }
      }
    } catch (err: any) {
      console.error('Falha no login:', err);
      const msg = err?.message || String(err);
      if (err?.code === 'auth/popup-blocked' || msg.includes('popup')) {
        setLoginError('O navegador bloqueou a janela pop-up do Google. Por favor, libere pop-ups no seu navegador e tente novamente.');
      } else if (err?.code === 'auth/popup-closed-by-user') {
        setLoginError('A janela de login foi fechada antes de concluir.');
      } else if (err?.code === 'auth/unauthorized-domain') {
        setLoginError('Este domínio não está na lista de domínios autorizados do Firebase Auth.');
      } else {
        setLoginError('Erro ao autenticar com o Google: ' + msg);
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    try {
      await logoutUser();
      setUser(null);
      setToken(null);
      setNeedsAuth(true);
      setIsGuestMode(false);
      setDriveFiles([]);
      setDriveFolderId(null);
    } catch (err) {
      console.error('Falha ao deslogar:', err);
    }
  };

  // Drag and Drop handlers
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFilesAdded(Array.from(e.dataTransfer.files));
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleFilesAdded(Array.from(e.target.files));
    }
  };

  const triggerFileInput = () => {
    fileInputRef.current?.click();
  };

  // Convert uploaded Files to BatchFiles
  const handleFilesAdded = (rawFiles: File[]) => {
    // Filter only images
    const imageFiles = rawFiles.filter(f => f.type.startsWith('image/'));
    if (imageFiles.length === 0) return;

    const newBatchFiles: BatchFile[] = imageFiles.map(file => {
      const id = Math.random().toString(36).substring(2, 9);
      return {
        id,
        file,
        name: file.name,
        size: file.size,
        originalUrl: URL.createObjectURL(file),
        status: 'pending',
        progress: 0
      };
    });

    setFiles(prev => {
      const updated = [...prev, ...newBatchFiles];
      if (!selectedFileId && updated.length > 0) {
        setSelectedFileId(updated[0].id);
      }
      return updated;
    });
  };

  const removeFile = (id: string) => {
    setFiles(prev => {
      const target = prev.find(f => f.id === id);
      if (target) {
        URL.revokeObjectURL(target.originalUrl);
        if (target.processedUrl) URL.revokeObjectURL(target.processedUrl);
      }
      const filtered = prev.filter(f => f.id !== id);
      if (selectedFileId === id) {
        setSelectedFileId(filtered.length > 0 ? filtered[0].id : null);
      }
      return filtered;
    });
  };

  const clearQueue = () => {
    files.forEach(f => {
      URL.revokeObjectURL(f.originalUrl);
      if (f.processedUrl) URL.revokeObjectURL(f.processedUrl);
    });
    setFiles([]);
    setSelectedFileId(null);
  };

  // Process a single file
  const processSingleFile = async (item: BatchFile, activeToken: string | null = null): Promise<BatchFile> => {
    // Helper to update state inside loops
    const updateItemState = (updates: Partial<BatchFile>) => {
      setFiles(prev => prev.map(f => f.id === item.id ? { ...f, ...updates } : f));
    };

    updateItemState({ status: 'processing', progress: 0, error: undefined });

    try {
      // Configuration for background removal
      const resultBlob = await (removeBackground as any)(item.file, {
        progress: (key: string, current: number, total: number) => {
          const percent = Math.round((current / total) * 100);
          
          // Provide user friendly stage labels
          let stageLabel = 'Processando...';
          if (key.includes('fetch')) {
            stageLabel = 'Fazendo download do modelo de IA...';
          } else if (key.includes('onnx')) {
            stageLabel = 'Carregando rede neural...';
          } else if (key.includes('compute')) {
            stageLabel = 'Removendo o fundo da imagem...';
          }
          
          setModelLoadingText(stageLabel);
          updateItemState({ progress: percent });
        }
      });

      // Convert result to selected export format if different
      let finalBlob = resultBlob;
      const targetMime = exportFormat === 'webp' ? 'image/webp' : 'image/png';
      
      if (exportFormat === 'webp') {
        // Convert Blob to webp on client canvas to ensure highest quality WebP resolution
        finalBlob = await convertBlobFormat(resultBlob, 'image/webp', 0.95);
      }

      const processedUrl = URL.createObjectURL(finalBlob);
      const outputFileName = item.name.substring(0, item.name.lastIndexOf('.')) + `_remover.${exportFormat}`;

      let driveUrl: string | undefined = undefined;

      // Handle Automatic Google Drive Saving
      const currentToken = activeToken || token;
      if (autoSaveToDrive && currentToken && driveFolderId) {
        updateItemState({ status: 'saving_drive', processedUrl, processedBlob: finalBlob });
        try {
          const uploadRes = await uploadFileToDrive(
            currentToken,
            finalBlob,
            outputFileName,
            targetMime,
            driveFolderId
          );
          driveUrl = uploadRes.webViewLink;
        } catch (uploadErr) {
          console.error('Falha ao salvar no Google Drive:', uploadErr);
          // Don't fail the entire process if only cloud upload fails
        }
      }

      const finalState: BatchFile = {
        ...item,
        status: 'completed',
        progress: 100,
        processedUrl,
        processedBlob: finalBlob,
        driveUrl
      };

      setFiles(prev => prev.map(f => f.id === item.id ? finalState : f));
      return finalState;

    } catch (err: any) {
      console.error('Erro ao processar arquivo:', err);
      const errMsg = err?.message || 'Falha ao remover o fundo';
      updateItemState({ status: 'failed', error: errMsg, progress: 0 });
      return { ...item, status: 'failed', error: errMsg, progress: 0 };
    }
  };

  // Convert formats via Canvas (with preserved quality and size)
  const convertBlobFormat = (blob: Blob, mimeType: string, quality: number): Promise<Blob> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(blob);
          return;
        }
        ctx.drawImage(img, 0, 0);
        canvas.toBlob((result) => {
          if (result) resolve(result);
          else resolve(blob);
        }, mimeType, quality);
      };
      img.onerror = () => resolve(blob);
      img.src = URL.createObjectURL(blob);
    });
  };

  // Process the entire batch queue sequentially to avoid browser crash/out-of-memory
  const handleProcessAll = async () => {
    if (files.length === 0 || isProcessingAll) return;
    setIsProcessingAll(true);

    // If autoSaveToDrive is requested but no token exists, prompt OAuth sign in first
    let activeToken = token;
    if (autoSaveToDrive && !token) {
      try {
        const loginRes = await googleSignIn();
        if (loginRes) {
          activeToken = loginRes.accessToken;
          setToken(loginRes.accessToken);
          setUser(loginRes.user);
          setNeedsAuth(false);
          const fId = await getOrCreateFolder(loginRes.accessToken);
          setDriveFolderId(fId);
        }
      } catch (loginErr) {
        console.error('Cancelou login, processando localmente sem salvar no Google Drive');
        setAutoSaveToDrive(false);
      }
    }

    const pendingFiles = files.filter(f => f.status === 'pending' || f.status === 'failed');
    
    for (const item of pendingFiles) {
      await processSingleFile(item, activeToken);
    }

    // Refresh Google Drive files list at the end of the batch
    if (autoSaveToDrive && activeToken && driveFolderId) {
      fetchDriveFiles(activeToken, driveFolderId);
    }

    setIsProcessingAll(false);
    setModelLoadingText('');
  };

  // Download individual file
  const handleDownloadSingle = (item: BatchFile) => {
    if (!item.processedUrl) return;
    const link = document.createElement('a');
    link.href = item.processedUrl;
    const originalNameNoExt = item.name.substring(0, item.name.lastIndexOf('.')) || item.name;
    link.download = `${originalNameNoExt}_remover.${exportFormat}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Download all completed processed files in a single ZIP
  const handleDownloadAllZip = async () => {
    const completed = files.filter(f => f.status === 'completed' && f.processedBlob);
    if (completed.length === 0) return;

    setIsDownloadingZip(true);
    try {
      const zip = new JSZip();
      
      for (const item of completed) {
        const originalNameNoExt = item.name.substring(0, item.name.lastIndexOf('.')) || item.name;
        const outName = `${originalNameNoExt}_remover.${exportFormat}`;
        if (item.processedBlob) {
          zip.file(outName, item.processedBlob);
        }
      }

      const zipContent = await zip.generateAsync({ type: 'blob' });
      const downloadUrl = URL.createObjectURL(zipContent);
      
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = `imagens_sem_fundo_lote.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(downloadUrl);
    } catch (err) {
      console.error('Erro ao gerar ZIP:', err);
    } finally {
      setIsDownloadingZip(false);
    }
  };

  // Get selected file
  const selectedFile = files.find(f => f.id === selectedFileId);

  // Compute batch statistics
  const totalFiles = files.length;
  const processedCount = files.filter(f => f.status === 'completed').length;
  const failedCount = files.filter(f => f.status === 'failed').length;
  const pendingCount = files.filter(f => f.status === 'pending').length;
  const progressPercent = totalFiles > 0 ? Math.round((processedCount / totalFiles) * 100) : 0;

  if (isCheckingAuth) {
    return (
      <div id="auth-loading" className="min-h-screen bg-slate-50 flex flex-col items-center justify-center font-sans antialiased">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-indigo-600 flex items-center justify-center text-white shadow-lg shadow-indigo-200 animate-pulse">
            <Sparkles size={24} />
          </div>
          <div className="flex items-center gap-2 text-slate-500 font-medium text-sm">
            <Loader2 size={16} className="animate-spin text-indigo-500" />
            <span>Verificando sessão...</span>
          </div>
        </div>
      </div>
    );
  }

  if (!isGuestMode && (needsAuth || !user || !token)) {
    return (
      <div id="login-screen" className="min-h-screen bg-slate-50 text-slate-800 font-sans antialiased overflow-x-hidden flex flex-col justify-between">
        {/* Top Navbar */}
        <header className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-6">
          <div className="bg-white/95 backdrop-blur-md border border-slate-200/80 rounded-[28px] shadow-sm px-6 py-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-indigo-600 to-indigo-500 text-white flex items-center justify-center shadow-md shadow-indigo-200">
                <Sparkles size={22} className="animate-pulse" />
              </div>
              <div>
                <h1 className="text-lg font-display font-bold tracking-tight text-slate-900 leading-tight">
                  BackgroundRemover
                </h1>
                <p className="text-[10px] text-slate-400 font-medium">
                  IA Local • Sem Servidores
                </p>
              </div>
            </div>
            
            <button
              id="header-login-btn"
              onClick={handleLogin}
              disabled={isLoggingIn}
              className="inline-flex items-center gap-2 text-xs font-bold px-4 py-2.5 rounded-2xl bg-slate-900 text-white hover:bg-slate-800 transition-all shadow-sm cursor-pointer disabled:opacity-50"
            >
              {isLoggingIn ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Sparkles size={14} />
              )}
              Acessar Painel
            </button>
          </div>
        </header>

        {/* Hero & Bento Section */}
        <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-12 flex-grow flex flex-col justify-center">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            
            {/* Left Column: Premium Title & CTA */}
            <div className="lg:col-span-6 flex flex-col gap-6 text-center lg:text-left">
              <span className="inline-flex items-center gap-1.5 self-center lg:self-start text-[11px] font-bold uppercase tracking-wider text-indigo-600 bg-indigo-50 border border-indigo-100 px-3.5 py-1.5 rounded-full">
                <Sparkles size={12} />
                Inteligência Artificial de Ponta
              </span>
              
              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-display font-extrabold tracking-tight text-slate-900 leading-tight">
                Remova fundos de imagens <span className="bg-gradient-to-r from-indigo-600 to-violet-500 bg-clip-text text-transparent">em lote</span> instantaneamente.
              </h1>
              
              <p className="text-sm sm:text-base text-slate-500 font-medium leading-relaxed max-w-xl mx-auto lg:mx-0">
                Remova o fundo de dezenas de fotos simultaneamente com alta precisão profissional. Todo o processamento ocorre no seu computador, de forma 100% privada e ilimitada. Salve diretamente no seu Google Drive com um clique.
              </p>

              {/* Login CTA Box */}
              <div className="mt-2 bg-white border border-slate-200/85 rounded-3xl p-6 shadow-md max-w-md mx-auto lg:mx-0">
                <h3 className="text-sm font-display font-bold text-slate-950 mb-1">
                  Conecte com sua conta Google
                </h3>
                <p className="text-xs text-slate-400 mb-4 leading-normal">
                  Ao logar com o Google, nós criamos automaticamente uma pasta segura em seu Drive para exportar seus resultados sem esforço.
                </p>

                {loginError && (
                  <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl flex items-start gap-2">
                    <AlertCircle size={16} className="shrink-0 mt-0.5" />
                    <span className="leading-snug">{loginError}</span>
                  </div>
                )}
                
                <div className="flex flex-col gap-2.5">
                  <button
                    id="google-signin-btn-hero"
                    onClick={handleLogin}
                    disabled={isLoggingIn}
                    className="w-full inline-flex items-center justify-center gap-3 text-sm font-bold px-5 py-3.5 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 shadow-sm transition-all hover:border-slate-300 active:scale-98 cursor-pointer disabled:opacity-50"
                  >
                    {isLoggingIn ? (
                      <Loader2 size={18} className="animate-spin text-slate-400" />
                    ) : (
                      <svg className="w-5 h-5" viewBox="0 0 48 48">
                        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
                        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
                        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
                        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
                      </svg>
                    )}
                    {isLoggingIn ? 'Autenticando...' : 'Conectar com Google Drive'}
                  </button>

                  <button
                    id="guest-mode-btn"
                    onClick={() => setIsGuestMode(true)}
                    className="w-full text-center text-xs font-semibold text-slate-500 hover:text-slate-800 py-2 transition-colors cursor-pointer"
                  >
                    Ou usar sem login (Modo Local)
                  </button>
                </div>
              </div>
            </div>

            {/* Right Column: Visual Mockup Showcase */}
            <div className="lg:col-span-6 flex flex-col gap-6">
              {/* Premium Slider Mockup */}
              <div className="bg-white border border-slate-200/80 p-4 rounded-[32px] shadow-lg relative overflow-hidden group">
                <div className="absolute top-4 left-4 z-10 bg-slate-900/85 backdrop-blur-md text-white text-[10px] font-bold tracking-wider uppercase px-3 py-1.5 rounded-full flex items-center gap-1.5 shadow-sm">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                  Demonstração Interativa
                </div>
                
                {/* Visual Before/After interactive slider */}
                <InteractiveMockupSlider />
              </div>

              {/* Mini Features Grid */}
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-white border border-slate-100 p-5 rounded-2xl shadow-sm hover:shadow-md transition-shadow">
                  <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center mb-3">
                    <Cloud size={16} />
                  </div>
                  <h4 className="text-xs font-display font-bold text-slate-900">Nuvem Integrada</h4>
                  <p className="text-[10px] text-slate-400 mt-1 leading-normal">
                    Salve dezenas de arquivos processados de forma organizada no Google Drive.
                  </p>
                </div>
                <div className="bg-white border border-slate-100 p-5 rounded-2xl shadow-sm hover:shadow-md transition-shadow">
                  <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center mb-3">
                    <HardDrive size={16} />
                  </div>
                  <h4 className="text-xs font-display font-bold text-slate-900">IA Local no Navegador</h4>
                  <p className="text-[10px] text-slate-400 mt-1 leading-normal">
                    Rede neural de ultra-resolução que roda diretamente na sua máquina.
                  </p>
                </div>
              </div>
            </div>

          </div>
        </main>

        {/* Footer */}
        <footer className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 border-t border-slate-200/50 text-center text-[11px] text-slate-400 font-medium">
          <p>© 2026 BackgroundRemover • Alta Qualidade de Recorte de Imagem em Lote • 100% Gratuito</p>
        </footer>
      </div>
    );
  }

  return (
    <div id="app-root" className="min-h-screen bg-slate-50 text-slate-800 font-sans antialiased pb-12">
      {/* Header Banner */}
      <header className="sticky top-4 z-40 max-w-7xl mx-auto px-4 sm:px-6 pt-4">
        <div className="bg-white/95 backdrop-blur-md border border-slate-200/80 rounded-2xl md:rounded-[32px] shadow-sm px-6 py-4.5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          
          {/* Logo / Brand */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-indigo-600 to-indigo-500 text-white flex items-center justify-center shadow-md shadow-indigo-200">
              <Sparkles size={22} className="animate-pulse" />
            </div>
            <div>
              <h1 className="text-xl font-display font-bold tracking-tight text-slate-900 flex items-center gap-2">
                Removedor de Fundo em Lote
              </h1>
              <p className="text-xs text-slate-500 font-medium font-sans">
                Alta Qualidade & Resolução • IA Local Sem Limites
              </p>
            </div>
          </div>

          {/* Authentication State & Cloud sync */}
          <div className="flex items-center gap-3 self-start md:self-auto">
            {user ? (
              <div className="flex items-center gap-3 bg-slate-50 border border-slate-200 rounded-2xl p-1.5 pl-3">
                <div className="flex items-center gap-2.5">
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || 'User'}
                      className="w-7 h-7 rounded-full border border-white shadow-sm"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-full bg-indigo-100 text-indigo-700 font-bold text-xs flex items-center justify-center">
                      {user.displayName ? user.displayName[0].toUpperCase() : 'U'}
                    </div>
                  )}
                  <div className="hidden sm:block">
                    <p className="text-xs font-semibold text-slate-800 truncate max-w-[120px]">
                      {user.displayName || 'Usuário Conectado'}
                    </p>
                    <p className="text-[10px] text-indigo-600 font-bold flex items-center gap-1">
                      <Cloud size={10} /> Google Drive Ativo
                    </p>
                  </div>
                </div>
                <button
                  id="sign-out-btn"
                  onClick={handleLogout}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-white transition-all border border-transparent hover:border-slate-200"
                  title="Desconectar do Google Drive"
                >
                  <LogOut size={15} />
                </button>
              </div>
            ) : (
              <button
                id="google-signin-btn"
                onClick={handleLogin}
                disabled={isLoggingIn}
                className="inline-flex items-center gap-2 text-xs font-semibold px-4.5 py-2.5 rounded-2xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 shadow-sm transition-all hover:border-slate-300 disabled:opacity-50"
              >
                {isLoggingIn ? (
                  <Loader2 size={15} className="animate-spin text-slate-400" />
                ) : (
                  <svg className="w-4 h-4" viewBox="0 0 48 48">
                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
                    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
                    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
                  </svg>
                )}
                Conectar Google Drive
              </button>
            )}
          </div>

        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto p-4 md:p-6 lg:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Side: Upload & Queue (8 columns on large screens) */}
        <section className="lg:col-span-7 flex flex-col gap-6">
          
          {/* Drag & Drop Upload Zone */}
          <div
            id="dropzone"
            onDragEnter={handleDrag}
            onDragOver={handleDrag}
            onDragLeave={handleDrag}
            onDrop={handleDrop}
            onClick={triggerFileInput}
            className={`border-2 border-dashed rounded-[32px] p-10 text-center cursor-pointer transition-all ${
              dragActive 
                ? 'border-indigo-500 bg-indigo-50/50 scale-[0.99]' 
                : 'border-slate-200 bg-white hover:border-indigo-400 hover:bg-slate-50/30 shadow-sm'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*"
              className="hidden"
              onChange={handleFileInputChange}
            />
            <div className="w-14 h-14 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto mb-4">
              <Upload size={28} />
            </div>
            <h3 className="text-base font-display font-bold text-slate-800">
              Arraste e solte suas fotos aqui
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Suporta múltiplos arquivos PNG, JPEG, WebP (alta resolução mantida)
            </p>
            <button
              id="upload-files-btn"
              type="button"
              className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold px-4.5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl shadow transition-all"
            >
              Procurar Arquivos
            </button>
          </div>

          {/* Bento Stats Panel */}
          <div className="grid grid-cols-3 gap-4">
            <div className="bg-white rounded-[24px] md:rounded-[32px] border border-slate-200/80 p-5 shadow-sm flex flex-col justify-between">
              <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Imagens na Fila</span>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="text-2xl font-display font-extrabold text-slate-800">{totalFiles}</span>
                <span className="text-xs text-slate-400">arqs</span>
              </div>
            </div>
            <div className="bg-indigo-50/40 rounded-[24px] md:rounded-[32px] border border-indigo-100/50 p-5 shadow-sm flex flex-col justify-between">
              <span className="text-[10px] uppercase tracking-wider text-indigo-600 font-bold">Processadas</span>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="text-2xl font-display font-extrabold text-indigo-700">{processedCount}</span>
                <span className="text-xs text-indigo-400">/{totalFiles}</span>
              </div>
            </div>
            <div className="bg-emerald-50/40 rounded-[24px] md:rounded-[32px] border border-emerald-100/50 p-5 shadow-sm flex flex-col justify-between">
              <span className="text-[10px] uppercase tracking-wider text-emerald-600 font-bold">Tempo Economizado</span>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="text-2xl font-display font-extrabold text-emerald-700">{processedCount * 15}s</span>
                <span className="text-xs text-emerald-400">est.</span>
              </div>
            </div>
          </div>

          {/* Queue card */}
          {files.length > 0 && (
            <div className="bg-white rounded-[32px] border border-slate-200/80 shadow-sm overflow-hidden flex flex-col">
              
              {/* Card Header & Controls */}
              <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-display font-bold text-slate-800">
                    Fila de Processamento
                  </span>
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700">
                    {files.length} {files.length === 1 ? 'imagem' : 'imagens'}
                  </span>
                </div>
                
                <div className="flex items-center gap-2">
                  <button
                    id="clear-queue-btn"
                    onClick={clearQueue}
                    disabled={isProcessingAll}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-rose-600 px-2.5 py-1.5 rounded-lg hover:bg-rose-50 transition-colors disabled:opacity-40"
                  >
                    <Trash2 size={14} />
                    Limpar
                  </button>
                  <button
                    id="process-all-btn"
                    onClick={handleProcessAll}
                    disabled={isProcessingAll}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl shadow transition-all disabled:opacity-60"
                  >
                    {isProcessingAll ? (
                      <>
                        <Loader2 size={14} className="animate-spin" />
                        Processando...
                      </>
                    ) : (
                      <>
                        <Play size={14} fill="currentColor" />
                        Iniciar Lote
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Real-time Global Batch Progress */}
              {isProcessingAll && (
                <div className="px-5 py-3.5 bg-indigo-50/40 border-b border-indigo-100/50">
                  <div className="flex items-center justify-between gap-4 text-xs font-semibold text-indigo-900 mb-1.5">
                    <span className="flex items-center gap-1.5">
                      <Loader2 size={13} className="animate-spin text-indigo-600" />
                      {modelLoadingText || 'Aguardando próximo arquivo...'}
                    </span>
                    <span>{progressPercent}% concluído</span>
                  </div>
                  <div className="w-full h-2 bg-indigo-100 rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-indigo-600 transition-all duration-300"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Files Queue List */}
              <div className="p-4 max-h-[380px] overflow-y-auto flex flex-col gap-2.5">
                <AnimatePresence initial={false}>
                  {files.map(item => (
                    <motion.div
                      key={item.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, x: -20 }}
                      transition={{ duration: 0.15 }}
                    >
                      <FileListItem
                        item={item}
                        isSelected={selectedFileId === item.id}
                        onSelect={() => setSelectedFileId(item.id)}
                        onRemove={() => removeFile(item.id)}
                        onDownload={() => handleDownloadSingle(item)}
                      />
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>

              {/* Batch Actions Footer */}
              {processedCount > 0 && (
                <div className="p-4 border-t border-slate-100 bg-slate-50/50 flex flex-wrap items-center justify-between gap-4">
                  <div className="text-xs text-slate-500 font-medium">
                    Sucesso: <strong>{processedCount}</strong> / <strong>{totalFiles}</strong> processados
                  </div>
                  <button
                    id="download-zip-btn"
                    onClick={handleDownloadAllZip}
                    disabled={isDownloadingZip}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow transition-all disabled:opacity-50"
                  >
                    {isDownloadingZip ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <FileArchive size={14} />
                    )}
                    Baixar Lote (.ZIP)
                  </button>
                </div>
              )}

            </div>
          )}

          {/* Drive Recent Files / Cloud Storage Dashboard */}
          {user && (
            <div className="bg-white rounded-[32px] border border-slate-200/80 shadow-sm overflow-hidden">
              <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <div className="flex items-center gap-2">
                  <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
                    <Cloud size={18} />
                  </div>
                  <div>
                    <h3 className="text-sm font-display font-bold text-slate-800">
                      Arquivos no Google Drive
                    </h3>
                    <p className="text-[10px] text-slate-400 font-medium">
                      Salvos automaticamente na pasta do aplicativo
                    </p>
                  </div>
                </div>

                <button
                  id="refresh-drive-btn"
                  onClick={() => driveFolderId && fetchDriveFiles(token!, driveFolderId)}
                  disabled={isFetchingDriveFiles}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
                  title="Atualizar lista"
                >
                  {isFetchingDriveFiles ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M4 4v5h.582m15.356 2A8.001 8.001 0 1121.21 8H17" />
                    </svg>
                  )}
                </button>
              </div>

              {isFetchingDriveFiles && driveFiles.length === 0 ? (
                <div className="p-8 text-center text-slate-400">
                  <Loader2 size={20} className="animate-spin mx-auto text-indigo-500 mb-2" />
                  <span className="text-xs">Buscando histórico do Google Drive...</span>
                </div>
              ) : driveFiles.length > 0 ? (
                <div className="p-5 divide-y divide-slate-100 max-h-[250px] overflow-y-auto">
                  {driveFiles.map(file => (
                    <div key={file.id} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-slate-50 border border-slate-200 flex-shrink-0 flex items-center justify-center overflow-hidden">
                          {file.thumbnailLink ? (
                            <img
                              src={file.thumbnailLink}
                              alt={file.name}
                              className="w-full h-full object-cover"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <ImageIcon size={14} className="text-slate-400" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-700 truncate" title={file.name}>
                            {file.name}
                          </p>
                          <p className="text-[10px] text-slate-400">
                            {new Date(file.createdTime).toLocaleDateString('pt-BR', {
                              hour: '2-digit',
                              minute: '2-digit'
                            })}
                          </p>
                        </div>
                      </div>

                      <a
                        href={file.webViewLink}
                        target="_blank"
                        rel="noreferrer"
                        className="p-1.5 rounded-lg text-indigo-500 hover:text-indigo-700 hover:bg-indigo-50 transition-colors flex-shrink-0 flex items-center gap-1 text-[11px] font-bold"
                      >
                        Ver no Drive
                        <ExternalLink size={11} />
                      </a>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-8 text-center text-slate-400">
                  <FolderCheck size={24} className="mx-auto text-slate-300 mb-2" />
                  <p className="text-xs font-medium">Sua pasta do Google Drive está vazia</p>
                  <p className="text-[10px] text-slate-400 mt-0.5">As fotos removidas serão salvas automaticamente aqui</p>
                </div>
              )}
            </div>
          )}

        </section>

        {/* Right Side: Active Image Preview & Settings (5 columns on large screens) */}
        <section className="lg:col-span-5 flex flex-col gap-6">
          
          {/* Settings Panel */}
          <div className="bg-slate-900 text-white rounded-[32px] border border-slate-800 p-6 md:p-8 shadow-xl flex flex-col gap-4">
            <h3 className="text-sm font-display font-bold text-white mb-2 flex items-center gap-1.5">
              <Settings size={16} className="text-indigo-400" />
              Configurações de Exportação
            </h3>

            <div className="flex flex-col gap-4">
              
              {/* Output Format Select */}
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                  Formato de Saída
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    id="format-png-btn"
                    onClick={() => setExportFormat('png')}
                    className={`px-3 py-2.5 rounded-xl border text-xs font-bold transition-all text-center cursor-pointer ${
                      exportFormat === 'png'
                        ? 'border-indigo-500 bg-indigo-600 text-white shadow-md'
                        : 'border-slate-800 bg-slate-800 text-slate-300 hover:bg-slate-700/60 hover:text-white'
                    }`}
                  >
                    PNG (Transparente)
                  </button>
                  <button
                    id="format-webp-btn"
                    onClick={() => setExportFormat('webp')}
                    className={`px-3 py-2.5 rounded-xl border text-xs font-bold transition-all text-center cursor-pointer ${
                      exportFormat === 'webp'
                        ? 'border-indigo-500 bg-indigo-600 text-white shadow-md'
                        : 'border-slate-800 bg-slate-800 text-slate-300 hover:bg-slate-700/60 hover:text-white'
                    }`}
                  >
                    WebP (Otimizado)
                  </button>
                </div>
                <p className="text-[10px] text-slate-400 mt-1.5 leading-relaxed">
                  {exportFormat === 'png' 
                    ? 'Qualidade máxima absoluta e suporte universal para transparência.' 
                    : 'Ficheiros até 80% menores sem perda perceptível de qualidade.'}
                </p>
              </div>

              {/* Auto Save to Drive Toggle */}
              <div className="pt-4 border-t border-slate-800">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <label className="text-xs font-bold text-slate-200 flex items-center gap-1">
                      Salvar no Google Drive
                      <Cloud size={13} className="text-indigo-400" />
                    </label>
                    <p className="text-[10px] text-slate-400 leading-normal mt-0.5">
                      Upload automático dos resultados após processamento
                    </p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer select-none">
                    <input
                      id="autosave-toggle"
                      type="checkbox"
                      checked={autoSaveToDrive}
                      onChange={(e) => setAutoSaveToDrive(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-slate-600 after:border-slate-500 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-500"></div>
                  </label>
                </div>

                {!user && autoSaveToDrive && (
                  <div className="mt-3 p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-[10px] flex items-start gap-1.5">
                    <AlertCircle size={14} className="text-amber-500 flex-shrink-0 mt-0.5" />
                    <p className="leading-relaxed">
                      Você precisa <strong>Conectar o Google Drive</strong> no topo para que o salvamento automático funcione.
                    </p>
                  </div>
                )}
              </div>

            </div>
          </div>

          {/* Before / After Preview Visualizer */}
          <div className="bg-white rounded-[32px] border border-slate-200/80 p-6 md:p-8 shadow-sm flex flex-col gap-4">
            <h3 className="text-sm font-display font-bold text-slate-800 flex items-center justify-between">
              <span>Comparação Antes / Depois</span>
              {selectedFile && (
                <span className="text-xs text-indigo-600 font-semibold truncate max-w-[150px]">
                  {selectedFile.name}
                </span>
              )}
            </h3>

            {selectedFile ? (
              <div className="flex flex-col gap-4">
                
                {/* Active Slider View */}
                <ImageComparisonSlider
                  originalUrl={selectedFile.originalUrl}
                  processedUrl={selectedFile.processedUrl}
                />

                {/* Status-specific action buttons for selected item */}
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-700 truncate">
                      {selectedFile.name}
                    </p>
                    <p className="text-[10px] text-slate-400">
                      {(selectedFile.size / 1024 / 1024).toFixed(2)} MB • {selectedFile.status === 'completed' ? 'Fundo Removido' : 'Pendente'}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0">
                    {selectedFile.status === 'pending' || selectedFile.status === 'failed' ? (
                      <button
                        id="process-single-btn"
                        onClick={() => processSingleFile(selectedFile)}
                        disabled={isProcessingAll}
                        className="inline-flex items-center gap-1 text-xs font-bold px-3 py-2 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-xl hover:bg-indigo-100 transition-all disabled:opacity-40"
                      >
                        <Sparkles size={13} />
                        Processar
                      </button>
                    ) : selectedFile.status === 'completed' ? (
                      <button
                        id="download-single-btn"
                        onClick={() => handleDownloadSingle(selectedFile)}
                        className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-2 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 shadow-sm transition-all"
                      >
                        <Download size={13} />
                        Baixar
                      </button>
                    ) : null}
                  </div>
                </div>

                {selectedFile.error && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-100 text-rose-800 text-xs flex items-start gap-2">
                    <AlertCircle size={15} className="text-rose-500 flex-shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">Falha no processamento</p>
                      <p className="text-[11px] mt-0.5 opacity-90">{selectedFile.error}</p>
                    </div>
                  </div>
                )}

              </div>
            ) : (
              <div className="p-12 text-center text-slate-400 border border-dashed border-slate-200 rounded-[24px] bg-slate-50">
                <ImageIcon size={32} className="mx-auto text-slate-300 mb-3" />
                <p className="text-xs font-medium">Nenhuma imagem selecionada</p>
                <p className="text-[10px] text-slate-400 mt-1">
                  Faça o upload e clique em uma imagem na lista para visualizar
                </p>
              </div>
            )}
          </div>

        </section>

      </main>

      {/* Info Banner / Guide */}
      <footer className="max-w-7xl mx-auto px-4 md:px-6 pb-12 mt-4 text-center">
        <div className="inline-flex items-center gap-2 bg-indigo-50/50 border border-indigo-100/50 rounded-2xl p-4 max-w-2xl text-left shadow-sm">
          <HelpCircle size={20} className="text-indigo-600 flex-shrink-0 mt-0.5" />
          <p className="text-xs text-indigo-900 leading-relaxed font-medium">
            <strong>Dica de Desempenho:</strong> Este aplicativo utiliza inteligência artificial local de ponta que executa diretamente no seu navegador. Os dados nunca saem do seu computador para o processamento, garantindo máxima segurança e preservando 100% da resolução original! O primeiro processamento pode demorar alguns segundos a mais para realizar o download único da rede neural.
          </p>
        </div>
      </footer>
    </div>
  );
}

function InteractiveMockupSlider() {
  const [position, setPosition] = useState(50);
  const containerRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleMove = (clientX: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = clientX - rect.left;
    const pct = Math.max(0, Math.min(100, (x / rect.width) * 100));
    setPosition(pct);
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isDragging) handleMove(e.clientX);
    };
    const handleMouseUp = () => setIsDragging(false);
    
    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging]);

  return (
    <div 
      ref={containerRef}
      className="relative w-full aspect-video md:aspect-[16/10] bg-slate-900 rounded-[24px] overflow-hidden select-none cursor-ew-resize border border-slate-100"
      onMouseDown={(e) => {
        const rect = containerRef.current?.getBoundingClientRect();
        if (rect) {
          const x = e.clientX - rect.left;
          setPosition((x / rect.width) * 100);
          setIsDragging(true);
        }
      }}
    >
      {/* Background transparency checkerboard on the right */}
      <div className="absolute inset-0 bg-transparent-pattern bg-[length:16px_16px] bg-[cell-size:8px] opacity-20" />

      {/* BEFORE: Left side with background */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute inset-0 bg-gradient-to-tr from-indigo-500 via-teal-500 to-indigo-600 opacity-90" />
        
        {/* Abstract elements in background */}
        <div className="absolute top-[10%] left-[15%] w-24 h-24 rounded-full bg-yellow-300 blur-lg opacity-40 animate-pulse" />
        <div className="absolute bottom-[20%] right-[10%] w-36 h-36 rounded-full bg-pink-500 blur-xl opacity-35" />
      </div>

      {/* Underlayer (AFTER - background removed) */}
      <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
        <div className="relative w-[65%] h-[65%] text-white flex items-center justify-center drop-shadow-2xl">
          <svg viewBox="0 0 100 100" className="w-full h-full fill-current text-white drop-shadow-[0_10px_20px_rgba(255,255,255,0.15)]">
            <path d="M15,65 Q25,55 35,55 T55,45 T75,25 T88,35 T78,65 T48,72 T22,70 Z" fill="url(#sneakerGrad)" />
            <path d="M22,70 Q45,72 78,65 Q60,62 48,55 Q35,55 22,70 Z" fill="#312e81" opacity="0.4" />
            <path d="M45,47 Q55,45 65,37" stroke="white" strokeWidth="1.5" strokeLinecap="round" fill="none" opacity="0.6" />
            <circle cx="75" cy="33" r="1.5" fill="white" />
            <circle cx="71" cy="37" r="1.5" fill="white" />
            <circle cx="67" cy="41" r="1.5" fill="white" />
            <defs>
              <linearGradient id="sneakerGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#818cf8" />
                <stop offset="50%" stopColor="#4f46e5" />
                <stop offset="100%" stopColor="#3730a3" />
              </linearGradient>
            </defs>
          </svg>
        </div>
      </div>

      {/* Top layer (BEFORE - with background) */}
      <div 
        className="absolute inset-0 pointer-events-none overflow-hidden"
        style={{ clipPath: `polygon(0 0, ${position}% 0, ${position}% 100%, 0 100%)` }}
      >
        <div className="absolute inset-0 bg-gradient-to-tr from-rose-500 via-orange-400 to-indigo-600" />
        <div className="absolute top-[10%] left-[10%] w-32 h-32 rounded-full bg-yellow-300 blur-2xl opacity-40" />
        <div className="absolute bottom-[10%] right-[10%] w-32 h-32 rounded-full bg-violet-500 blur-2xl opacity-40" />

        <div className="absolute inset-0 flex items-center justify-center">
          <div className="relative w-[65%] h-[65%] text-white flex items-center justify-center drop-shadow-2xl">
            <svg viewBox="0 0 100 100" className="w-full h-full fill-current text-white">
              <path d="M15,65 Q25,55 35,55 T55,45 T75,25 T88,35 T78,65 T48,72 T22,70 Z" fill="url(#sneakerGradBefore)" />
              <path d="M22,70 Q45,72 78,65 Q60,62 48,55 Q35,55 22,70 Z" fill="#312e81" opacity="0.4" />
              <path d="M45,47 Q55,45 65,37" stroke="white" strokeWidth="1.5" strokeLinecap="round" fill="none" opacity="0.6" />
              <circle cx="75" cy="33" r="1.5" fill="white" />
              <circle cx="71" cy="37" r="1.5" fill="white" />
              <circle cx="67" cy="41" r="1.5" fill="white" />
              <defs>
                <linearGradient id="sneakerGradBefore" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#818cf8" />
                  <stop offset="50%" stopColor="#4f46e5" />
                  <stop offset="100%" stopColor="#3730a3" />
                </linearGradient>
              </defs>
            </svg>
          </div>
        </div>
      </div>

      {/* Slider line separator */}
      <div 
        className="absolute top-0 bottom-0 w-1 bg-white cursor-ew-resize flex items-center justify-center shadow-lg"
        style={{ left: `${position}%` }}
        onMouseDown={(e) => {
          e.stopPropagation();
          setIsDragging(true);
        }}
      >
        <div className="w-8 h-8 rounded-full bg-white text-slate-800 shadow-xl border border-slate-100 flex items-center justify-center hover:scale-110 transition-transform active:scale-95">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M8 9l-4 4 4 4m8-8l4 4-4 4" />
          </svg>
        </div>
      </div>

      {/* Labels */}
      <div className="absolute bottom-4 left-4 bg-slate-900/70 backdrop-blur-md text-white text-[10px] font-bold tracking-wider uppercase px-2.5 py-1.5 rounded-lg">
        Original
      </div>
      <div className="absolute bottom-4 right-4 bg-indigo-600/90 backdrop-blur-md text-white text-[10px] font-bold tracking-wider uppercase px-2.5 py-1.5 rounded-lg">
        Cortado
      </div>
    </div>
  );
}
