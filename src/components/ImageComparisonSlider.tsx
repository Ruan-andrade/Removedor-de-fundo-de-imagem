import React, { useState, useRef, useEffect } from 'react';
import { Eye, Image as ImageIcon } from 'lucide-react';

interface ImageComparisonSliderProps {
  originalUrl: string;
  processedUrl?: string;
  className?: string;
}

export default function ImageComparisonSlider({
  originalUrl,
  processedUrl,
  className = ''
}: ImageComparisonSliderProps) {
  const [sliderPosition, setSliderPosition] = useState<number>(50); // percentage (0 to 100)
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const handleMove = (clientX: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = clientX - rect.left;
    const percentage = Math.max(0, Math.min(100, (x / rect.width) * 100));
    setSliderPosition(percentage);
  };

  const handleTouchMove = (e: TouchEvent) => {
    if (!isDragging) return;
    handleMove(e.touches[0].clientX);
  };

  const handleMouseMove = (e: MouseEvent) => {
    if (!isDragging) return;
    handleMove(e.clientX);
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  useEffect(() => {
    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
      window.addEventListener('touchmove', handleTouchMove);
      window.addEventListener('touchend', handleMouseUp);
    }

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleMouseUp);
    };
  }, [isDragging]);

  const onMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const onTouchStart = () => {
    setIsDragging(true);
  };

  // If we don't have a processed image yet, just show the original with an indicator
  if (!processedUrl) {
    return (
      <div className={`relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 flex items-center justify-center aspect-square md:aspect-video ${className}`}>
        <img
          src={originalUrl}
          alt="Original"
          className="w-full h-full object-contain max-h-[450px]"
          referrerPolicy="no-referrer"
        />
        <div className="absolute top-4 left-4 bg-slate-900/70 backdrop-blur-md text-white text-xs font-semibold px-3 py-1.5 rounded-lg flex items-center gap-1.5 shadow-sm">
          <Eye size={14} />
          Visualização Original
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 select-none aspect-square md:aspect-video flex items-center justify-center max-h-[450px] ${className}`}
      onMouseDown={(e) => {
        // Allow clicking anywhere to jump the slider position
        const rect = containerRef.current?.getBoundingClientRect();
        if (rect) {
          const x = e.clientX - rect.left;
          setSliderPosition((x / rect.width) * 100);
        }
      }}
    >
      {/* Background/Checkerboard behind transparency */}
      <div className="absolute inset-0 bg-transparent-pattern bg-[length:16px_16px] bg-[cell-size:8px] pointer-events-none opacity-40" />

      {/* Under Layer: Processed image (Shows when slider moves right to left) */}
      <div className="absolute inset-0 flex items-center justify-center">
        <img
          src={processedUrl}
          alt="Processed background removed"
          className="w-full h-full object-contain max-h-[450px] pointer-events-none"
          referrerPolicy="no-referrer"
        />
      </div>

      {/* Top Layer: Original image (Clipped to sliderPosition) */}
      <div
        className="absolute inset-0 overflow-hidden flex items-center justify-center"
        style={{ clipPath: `polygon(0 0, ${sliderPosition}% 0, ${sliderPosition}% 100%, 0 100%)` }}
      >
        <img
          src={originalUrl}
          alt="Original"
          className="w-full h-full object-contain max-h-[450px] pointer-events-none"
          referrerPolicy="no-referrer"
        />
      </div>

      {/* Slider Divider Line */}
      <div
        className="absolute top-0 bottom-0 w-1 bg-white cursor-ew-resize flex items-center justify-center shadow-[0_0_10px_rgba(0,0,0,0.35)]"
        style={{ left: `${sliderPosition}%` }}
        onMouseDown={onMouseDown}
        onTouchStart={onTouchStart}
      >
        {/* Slider Handle Button */}
        <div className="w-8 h-8 rounded-full bg-white text-slate-800 shadow-lg border border-slate-200 flex items-center justify-center hover:scale-105 active:scale-95 transition-transform">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M8 9l-4 4 4 4m8-8l4 4-4 4" />
          </svg>
        </div>
      </div>

      {/* Labels */}
      <div className="absolute bottom-4 left-4 bg-slate-900/60 backdrop-blur-md text-white text-xs font-semibold px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 pointer-events-none shadow-sm">
        <ImageIcon size={13} />
        Original
      </div>
      <div className="absolute bottom-4 right-4 bg-indigo-600/80 backdrop-blur-md text-white text-xs font-semibold px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 pointer-events-none shadow-sm">
        <Eye size={13} />
        Sem Fundo
      </div>
    </div>
  );
}
