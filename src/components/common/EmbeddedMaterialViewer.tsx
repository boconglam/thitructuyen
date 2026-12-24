import React, { useState } from 'react';
import { LearningMaterial } from '../../types';
import { resolveEmbedMaterial } from '../../utils/embedHelper';
import {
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

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
              isDark
                ? 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
          >
            {expanded ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                <span>Thu gọn khung</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Mở rộng khung</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Embed Frame */}
      {safeEmbedUrl ? (
        <div className="w-full bg-black/95">
          {isVideoPlayer ? (
            <div
              className={`relative w-full transition-all ${
                expanded ? 'h-[620px]' : 'aspect-video'
              }`}
            >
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
          Liên kết học liệu không hợp lệ hoặc không thể hiển thị.
        </div>
      )}

      {/* Helper note */}
      <div
        className={`px-4 py-2 text-[11px] flex items-center justify-between gap-2 ${
          isDark ? 'bg-slate-900/60 text-slate-400' : 'bg-slate-100/80 text-slate-500'
        }`}
      >
        <div className="flex items-center gap-1.5">
          <Info className="w-3.5 h-3.5 shrink-0 text-indigo-400" />
          <span>
            {isVideoPlayer
              ? 'Trình phát video hiển thị trực tiếp trong khung xem. Nhấn "Mở rộng khung" để xem kích thước lớn hơn.'
              : 'Học liệu hiển thị trực tiếp trong khung xem. Nhấn "Mở rộng khung" để xem kích thước lớn hơn.'}
          </span>
        </div>
        {material.durationOrSize && (
          <span className="font-semibold shrink-0">{material.durationOrSize}</span>
        )}
      </div>
    </div>
  );
};
