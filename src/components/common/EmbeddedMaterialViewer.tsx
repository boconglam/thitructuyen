import React, { useState } from 'react';
import { LearningMaterial } from '../../types';
import { isSafeHttpUrl, resolveEmbedMaterial } from '../../utils/embedHelper';
import {
  ExternalLink,
  Maximize2,
  Minimize2,
  Youtube,
  Globe,
  FileText,
  Video,
  Info,
} from 'lucide-react';

interface EmbeddedMaterialViewerProps {
  material: LearningMaterial;
  theme?: 'light' | 'dark';
}

export const EmbeddedMaterialViewer: React.FC<EmbeddedMaterialViewerProps> = ({
  material,
  theme = 'light',
}) => {
  const [expanded, setExpanded] = useState(false);

  const resolved = resolveEmbedMaterial(material.embedUrl || material.url, material.type);
  const safeOriginalUrl = isSafeHttpUrl(material.url) ? material.url : '';
  const safeEmbedUrl = resolved.valid ? resolved.embedUrl : '';
  const effectiveType = material.type || resolved.detectedType;
  const isVideoPlayer = effectiveType === 'youtube' || effectiveType === 'video';

  const isDark = theme === 'dark';

  const TypeIcon =
    effectiveType === 'youtube'
      ? Youtube
      : effectiveType === 'video'
      ? Video
      : effectiveType === 'document'
      ? FileText
      : Globe;

  return (
    <div
      className={`rounded-2xl border overflow-hidden ${
        isDark
          ? 'bg-slate-950/90 border-slate-800 text-slate-200'
          : 'bg-slate-50 border-slate-200 text-slate-800'
      }`}
    >
      {/* Top Toolbar */}
      <div
        className={`px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 ${
          isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <TypeIcon
            className={`w-4 h-4 shrink-0 ${
              effectiveType === 'youtube'
                ? 'text-rose-500'
                : effectiveType === 'video'
                ? 'text-purple-500'
                : effectiveType === 'document'
                ? 'text-sky-500'
                : 'text-emerald-500'
            }`}
          />
          <span className="text-xs font-bold truncate">{material.title}</span>
          {(material.sourceName || resolved.sourceName) && (
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-mono shrink-0 ${
                isDark
                  ? 'bg-slate-800 text-slate-300 border border-slate-700'
                  : 'bg-slate-100 text-slate-600 border border-slate-200'
              }`}
            >
              {material.sourceName || resolved.sourceName}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!isVideoPlayer && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                isDark
                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
            >
              {expanded ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>Thu gọn</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Mở rộng khung</span>
                </>
              )}
            </button>
          )}

          {safeOriginalUrl && (
            <a
              href={safeOriginalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Mở trang gốc</span>
            </a>
          )}
        </div>
      </div>

      {/* Embed Frame */}
      {safeEmbedUrl ? (
        <div className="w-full bg-black/95">
          {isVideoPlayer ? (
            <div className="relative w-full aspect-video">
              <iframe
                src={safeEmbedUrl}
                title={material.title}
                className="absolute inset-0 w-full h-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
              />
            </div>
          ) : (
            <iframe
              src={safeEmbedUrl}
              title={material.title}
              className={`w-full border-0 bg-white transition-all ${
                expanded ? 'h-[620px]' : 'h-[400px]'
              }`}
              sandbox="allow-scripts allow-same-origin allow-popups allow-forms allow-presentation"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
            />
          )}
        </div>
      ) : (
        <div className="p-6 text-center text-xs text-rose-500">
          Liên kết học liệu không hợp lệ hoặc không thể nhúng.
        </div>
      )}

      {/* Helper note for external sites that disallow iframe */}
      <div
        className={`px-4 py-2 text-[11px] flex items-center justify-between gap-2 ${
          isDark ? 'bg-slate-900/60 text-slate-400' : 'bg-slate-100/80 text-slate-500'
        }`}
      >
        <div className="flex items-center gap-1.5">
          <Info className="w-3.5 h-3.5 shrink-0 text-indigo-400" />
          <span>
            {isVideoPlayer
              ? 'Trình phát video nhúng trực tiếp. Nếu video bị chặn phát nhúng bởi chủ kênh, hãy nhấn "Mở trang gốc".'
              : 'Một số website ngoài giới hạn hiển thị trong khung nhúng (X-Frame-Options). Nếu khung trắng, hãy nhấn "Mở trang gốc".'}
          </span>
        </div>
        {material.durationOrSize && (
          <span className="font-semibold shrink-0">{material.durationOrSize}</span>
        )}
      </div>
    </div>
  );
};
