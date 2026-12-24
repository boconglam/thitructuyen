import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../../context/AppContext';
import { AgencyPrintConfig, PrintPaperSize } from '../../types';
import {
  Printer,
  X,
  Award,
  FileText,
  Save,
  CheckCircle2,
  Building2,
  PenTool,
  Layers,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from 'lucide-react';
import { initialAgencyPrintConfig } from '../../data/initialData';

export interface PrintableDocumentItem {
  id: string;
  recipientType: 'individual' | 'collective';
  recipientName: string;
  studentCode?: string;
  className?: string;
  grade?: number | string;
  roomName?: string;
  examTitle: string;
  examCode?: string;
  subject?: string;
  academicYearName?: string;
  score?: number;
  totalScore?: number;
  convertedScore100?: number;
  rankLabel?: string;
  awardTitle?: string;
  classification?: string;
  passed?: boolean;
  disqualified?: boolean;
  answeredCount?: number;
  totalQuestions?: number;
  violationCount?: number;
  startTime?: string;
  submitTime?: string;
  proctorNotes?: string;
  docNumber?: string;
  customAchievementText?: string;
}

export type OfficialDocumentKind = 'certificate' | 'score_slip';

interface OfficialPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialMode: OfficialDocumentKind;
  items: PrintableDocumentItem[];
  initialIndex?: number;
  readOnlyStudentView?: boolean;
  allowModeSwitch?: boolean;
  contextTitle?: string;
}

const PAPER_DIMENSIONS: Record<
  PrintPaperSize,
  {
    label: string;
    shortLabel: string;
    widthMm: number;
    heightMm: number;
    widthPx: number;
    heightPx: number;
    cssSize: string;
  }
> = {
  a4_landscape: {
    label: 'A4 Ngang (297 × 210 mm)',
    shortLabel: 'A4 Ngang',
    widthMm: 297,
    heightMm: 210,
    widthPx: 1122,
    heightPx: 794,
    cssSize: 'A4 landscape',
  },
  a5_landscape: {
    label: 'A5 Ngang (210 × 148 mm)',
    shortLabel: 'A5 Ngang',
    widthMm: 210,
    heightMm: 148,
    widthPx: 794,
    heightPx: 559,
    cssSize: 'A5 landscape',
  },
  a4_portrait: {
    label: 'A4 Dọc (210 × 297 mm)',
    shortLabel: 'A4 Dọc',
    widthMm: 210,
    heightMm: 297,
    widthPx: 794,
    heightPx: 1122,
    cssSize: 'A4 portrait',
  },
};

function formatVietnameseDateLine(locationName: string, dateVal: string): string {
  const loc = (locationName || 'Vĩnh Long').trim();
  if (!dateVal) {
    const now = new Date();
    return `${loc}, ngày ${String(now.getDate()).padStart(2, '0')} tháng ${String(
      now.getMonth() + 1
    ).padStart(2, '0')} năm ${now.getFullYear()}`;
  }
  const parts = dateVal.split('-');
  if (parts.length === 3) {
    const [y, m, d] = parts;
    return `${loc}, ngày ${d} tháng ${m} năm ${y}`;
  }
  return `${loc}, ${dateVal}`;
}

function sanitizeCertificateText(rawText?: string): string {
  if (!rawText) return '';
  return rawText
    .replace(/\([^)]*(giám\s*sát|chống\s*gian\s*lận|an\s*ninh)[^)]*\)/gi, '')
    .replace(
      /[-–—·:,/]?\s*(giám\s*sát(?:\s*[,/&]\s*|\s+)(?:đa\s*tầng|chống\s*gian\s*lận|an\s*ninh)(?:\s*(?:đa\s*tầng|chống\s*gian\s*lận|AI))?|giám\s*sát\s*đa\s*tầng(?:\s*[,/&]\s*chống\s*gian\s*lận)?|chống\s*gian\s*lận(?:\s*đa\s*tầng)?)/gi,
      ''
    )
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.)])/g, '$1')
    .replace(/[-–—·:,]\s*$/, '')
    .trim();
}

function sanitizeCertificateExamTitle(rawTitle?: string): string {
  if (!rawTitle || !rawTitle.trim()) return 'Kỳ thi Trực tuyến';
  const cleaned = sanitizeCertificateText(rawTitle);
  return cleaned || rawTitle.trim();
}

function buildDefaultCertificateSubtitle(schoolNameValue?: string): string {
  const school = (schoolNameValue || initialAgencyPrintConfig.schoolName).trim();
  return `Hiệu Trưởng ${school}`;
}

function buildDefaultAchievementText(item: PrintableDocumentItem): string {
  const examLabel = sanitizeCertificateExamTitle(item.examTitle);
  const yearPart = item.academicYearName ? ` (${item.academicYearName})` : '';
  const scorePart =
    typeof item.score === 'number'
      ? ` với số điểm ${item.score}${item.totalScore ? `/${item.totalScore}` : ''}`
      : '';

  if (item.recipientType === 'collective') {
    const awardPart = item.awardTitle ? `đạt ${item.awardTitle}` : 'đã hoàn thành tốt';
    return `Đã ${awardPart}${scorePart} trong ${examLabel}${yearPart}.`;
  }

  // Only show official awarded rank/title per organizing committee rules
  const awardPart = item.awardTitle ? `đạt ${item.awardTitle}` : 'đã hoàn thành tốt';
  return `Đã ${awardPart}${scorePart} trong ${examLabel}${yearPart}.`;
}

/**
 * Administrative Header strictly adhering to Nghị định 30/2020/NĐ-CP:
 * - Left: Parent agency & School/Unit name centered coaxially with drawn SVG shape line (NO CSS underline)
 * - Right: Quốc hiệu & Tiêu ngữ centered coaxially with drawn SVG shape rule matching motto width (NO CSS underline)
 * - Both A5 landscape and A4 portrait (210mm wide) share matching compact typography so school name never wraps unintentionally.
 */
const AdministrativeHeader: React.FC<{
  parentAgency: string;
  schoolName: string;
  docNumber: string;
  dateLine: string;
  paperSize: PrintPaperSize;
}> = ({ parentAgency, schoolName, docNumber, dateLine, paperSize }) => {
  const isCompactWidth = paperSize === 'a5_landscape' || paperSize === 'a4_portrait';
  const agencyFont = isCompactWidth ? 'text-[10px]' : 'text-[13px]';
  const resolvedSchoolName = (schoolName || 'TRƯỜNG TRUNG HỌC PHỔ THÔNG HUỲNH TẤN PHÁT').trim();
  const schoolNoWrap = isCompactWidth && resolvedSchoolName.length <= 54 ? 'whitespace-nowrap' : '';
  const schoolFont = isCompactWidth
    ? `text-[10px] tracking-[0.01em] ${schoolNoWrap}`
    : 'text-[13.5px] tracking-[0.02em]';
  const quocHieuFont = isCompactWidth ? 'text-[10px] whitespace-nowrap' : 'text-[13px]';
  const tieuNguFont = isCompactWidth ? 'text-[11px] whitespace-nowrap' : 'text-[14px]';
  const metaFont = isCompactWidth ? 'text-[9.5px]' : 'text-[11.5px]';

  return (
    <div className="grid grid-cols-12 items-start gap-2 w-full text-slate-950 font-official-serif">
      {/* Left Column: Cơ quan chủ quản & Tên đơn vị */}
      <div className="col-span-6 flex flex-col items-center text-center">
        <div
          className={`${agencyFont} uppercase font-medium tracking-[0.03em] leading-snug text-slate-800`}
        >
          {parentAgency || 'SỞ GD&ĐT VĨNH LONG'}
        </div>
        <div
          className={`${schoolFont} uppercase font-bold leading-snug text-slate-950 mt-0.5`}
        >
          {resolvedSchoolName}
        </div>
        {/* Drawn Shape Line (NO text-decoration underline) centered coaxially */}
        <svg
          viewBox="0 0 180 6"
          className="mx-auto mt-1"
          style={{ width: isCompactWidth ? '92px' : '132px', height: '5px' }}
          aria-hidden="true"
        >
          <rect x="0" y="1.5" width="180" height="1.8" rx="0.9" fill="#0f172a" />
        </svg>
        <div className={`${metaFont} font-normal text-slate-800 mt-1`}>
          Số: {docNumber}
        </div>
      </div>

      {/* Right Column: Quốc hiệu & Tiêu ngữ căn giữa đồng trục, gạch dưới bằng shape */}
      <div className="col-span-6 flex flex-col items-center text-center">
        <div
          className={`${quocHieuFont} uppercase font-bold tracking-[0.015em] leading-snug text-slate-950`}
        >
          CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
        </div>
        {/* Inline coaxial box ensures the SVG line shape matches the exact width of Tiêu ngữ & stays centered on the same axis */}
        <div className="inline-flex flex-col items-center mt-0.5">
          <span className={`${tieuNguFont} font-bold leading-snug text-slate-950`}>
            Độc lập - Tự do - Hạnh phúc
          </span>
          <svg
            viewBox="0 0 240 8"
            className="w-full mt-[2px]"
            style={{ height: isCompactWidth ? '5px' : '6px' }}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <rect x="0" y="1.5" width="240" height="2.2" fill="#0f172a" />
          </svg>
        </div>
        <div className={`${metaFont} italic text-slate-800 mt-1.5`}>{dateLine}</div>
      </div>
    </div>
  );
};

/**
 * Vector Ceremonial Certificate Sheet (A4 Ngang or A5 Ngang)
 */
const CertificateSheet: React.FC<{
  item: PrintableDocumentItem;
  config: AgencyPrintConfig;
  paperSize: PrintPaperSize;
  certificateTitle: string;
  certificateSubtitle: string;
  achievementText: string;
  signerTitle: string;
  signerName: string;
  dateLine: string;
  docNumber: string;
}> = ({
  item,
  config,
  paperSize,
  certificateTitle,
  certificateSubtitle,
  achievementText,
  signerTitle,
  signerName,
  dateLine,
  docNumber,
}) => {
  const isA5 = paperSize === 'a5_landscape';
  const dim = PAPER_DIMENSIONS[paperSize];
  const cleanSubtitle = sanitizeCertificateText(certificateSubtitle);
  const cleanAchievementText = sanitizeCertificateText(achievementText);
  const officialAward = item.awardTitle?.trim() ? sanitizeCertificateText(item.awardTitle.trim()) : '';

  return (
    <div
      className="relative bg-[#fffef9] text-slate-950 overflow-hidden select-none box-border mx-auto"
      style={{
        width: `${dim.widthPx}px`,
        height: `${dim.heightPx}px`,
        padding: isA5 ? '20px 26px' : '30px 42px',
      }}
    >
      {/* Classical Multi-layer Ornamental Vector Frame */}
      <svg
        className="absolute inset-0 w-full h-full pointer-events-none"
        viewBox={`0 0 ${dim.widthPx} ${dim.heightPx}`}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {/* Outer Crimson-Gold Frame */}
        <rect
          x={isA5 ? 10 : 14}
          y={isA5 ? 10 : 14}
          width={dim.widthPx - (isA5 ? 20 : 28)}
          height={dim.heightPx - (isA5 ? 20 : 28)}
          fill="none"
          stroke="#b45309"
          strokeWidth={isA5 ? 2.5 : 3.5}
        />
        {/* Inner Delicate Gold Frame */}
        <rect
          x={isA5 ? 16 : 23}
          y={isA5 ? 16 : 23}
          width={dim.widthPx - (isA5 ? 32 : 46)}
          height={dim.heightPx - (isA5 ? 32 : 46)}
          fill="none"
          stroke="#d97706"
          strokeWidth={1}
        />
        {/* Inner Hairline */}
        <rect
          x={isA5 ? 19 : 27}
          y={isA5 ? 19 : 27}
          width={dim.widthPx - (isA5 ? 38 : 54)}
          height={dim.heightPx - (isA5 ? 38 : 54)}
          fill="none"
          stroke="#991b1b"
          strokeOpacity="0.35"
          strokeWidth={0.75}
        />

        {/* Four Corner Geometric Ornaments */}
        {[
          { cx: isA5 ? 16 : 23, cy: isA5 ? 16 : 23, sx: 1, sy: 1 },
          { cx: dim.widthPx - (isA5 ? 16 : 23), cy: isA5 ? 16 : 23, sx: -1, sy: 1 },
          { cx: isA5 ? 16 : 23, cy: dim.heightPx - (isA5 ? 16 : 23), sx: 1, sy: -1 },
          {
            cx: dim.widthPx - (isA5 ? 16 : 23),
            cy: dim.heightPx - (isA5 ? 16 : 23),
            sx: -1,
            sy: -1,
          },
        ].map((corner, idx) => {
          const s = isA5 ? 22 : 32;
          return (
            <g
              key={idx}
              transform={`translate(${corner.cx}, ${corner.cy}) scale(${corner.sx}, ${corner.sy})`}
            >
              <path
                d={`M 0 0 L ${s} 0 L ${s} 4 L 4 4 L 4 ${s} L 0 ${s} Z`}
                fill="#b45309"
                fillOpacity="0.88"
              />
              <rect x="7" y="7" width={s * 0.4} height={s * 0.4} fill="none" stroke="#991b1b" strokeWidth="1.2" />
              <circle cx={s * 0.25 + 6} cy={s * 0.25 + 6} r="2.2" fill="#b45309" />
            </g>
          );
        })}
      </svg>

      {/* Main Content Container */}
      <div
        className={`relative z-10 h-full flex flex-col justify-between ${
          isA5 ? 'px-4 py-2' : 'px-8 py-4'
        }`}
      >
        {/* 1. Administrative Top Header */}
        <AdministrativeHeader
          parentAgency={config.parentAgency}
          schoolName={config.schoolName}
          docNumber={docNumber}
          dateLine={dateLine}
          paperSize={paperSize}
        />

        {/* 2. Ceremonial Centerpiece */}
        <div className={`flex flex-col items-center text-center ${isA5 ? 'my-1' : 'my-2'}`}>
          {/* Subtle Gold Emblem Shape */}
          <svg
            viewBox="0 0 180 28"
            className="mx-auto"
            style={{ width: isA5 ? '110px' : '150px', height: isA5 ? '18px' : '24px' }}
            aria-hidden="true"
          >
            <path d="M 10 14 Q 45 24 72 15" fill="none" stroke="#b45309" strokeWidth="1.6" />
            <path d="M 170 14 Q 135 24 108 15" fill="none" stroke="#b45309" strokeWidth="1.6" />
            <polygon
              points="90,3 93.2,10.2 101,10.8 95,15.8 96.8,23.5 90,19.4 83.2,23.5 85,15.8 79,10.8 86.8,10.2"
              fill="#b45309"
            />
          </svg>

          <h1
            className={`font-ceremonial-display font-extrabold uppercase tracking-[0.06em] text-[#991b1b] leading-none ${
              isA5 ? 'text-[26px] mt-1' : 'text-[38px] mt-1.5'
            }`}
          >
            {certificateTitle || 'GIẤY CHỨNG NHẬN'}
          </h1>

          {/* Tapered Vector Shape Ornament Divider (No Underline CSS) */}
          <svg
            viewBox="0 0 280 10"
            className="mx-auto mt-1.5"
            style={{ width: isA5 ? '190px' : '260px', height: '8px' }}
            aria-hidden="true"
          >
            <line x1="0" y1="5" x2="124" y2="5" stroke="#b45309" strokeWidth="1.3" />
            <polygon points="140,1 146,5 140,9 134,5" fill="#991b1b" />
            <line x1="156" y1="5" x2="280" y2="5" stroke="#b45309" strokeWidth="1.3" />
          </svg>

          {cleanSubtitle && (
            <p
              className={`font-official-serif uppercase font-bold tracking-[0.08em] text-slate-800 ${
                isA5 ? 'text-[10.5px] mt-1' : 'text-[13px] mt-1.5'
              }`}
            >
              {cleanSubtitle}
            </p>
          )}
        </div>

        {/* 3. Recipient & Recognition Body */}
        <div
          className={`flex flex-col items-center text-center font-official-serif ${
            isA5 ? 'space-y-1.5' : 'space-y-2.5'
          }`}
        >
          <p className={`italic text-slate-700 ${isA5 ? 'text-[12px]' : 'text-[15px]'}`}>
            {item.recipientType === 'collective'
              ? 'Trân trọng chứng nhận tập thể:'
              : 'Trân trọng chứng nhận em:'}
          </p>

          <div
            className={`font-ceremonial-display font-extrabold uppercase tracking-[0.03em] text-slate-950 ${
              isA5 ? 'text-[22px]' : 'text-[31px]'
            } leading-tight`}
          >
            {item.recipientType === 'collective'
              ? `TẬP THỂ LỚP ${item.recipientName}`
              : item.recipientName}
          </div>

          {/* Class & School info ONLY (No studentCode, No test duration) */}
          <div
            className={`flex flex-wrap items-center justify-center gap-2 text-slate-700 font-semibold ${
              isA5 ? 'text-[11px]' : 'text-[13.5px]'
            }`}
          >
            {item.className && (
              <>
                <span>Lớp: {item.className}</span>
                <span aria-hidden="true">·</span>
              </>
            )}
            {item.grade && (
              <>
                <span>Khối {item.grade}</span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span>{config.schoolName}</span>
          </div>

          <p
            className={`font-official-serif text-slate-900 leading-relaxed max-w-3xl ${
              isA5 ? 'text-[12px] px-4' : 'text-[15.5px] px-8'
            }`}
            style={{ textWrap: 'balance' } as React.CSSProperties}
          >
            {cleanAchievementText}
          </p>
        </div>

        {/* 4. Bottom Verification Seal & Keyboard-Entered Signer Block */}
        <div className="grid grid-cols-12 items-end gap-4 pt-1 font-official-serif">
          {/* Left: Verification Stamp Motif & Registry Ref (NO studentCode, NO duration, NO non-award rank) */}
          <div className="col-span-6 flex items-end gap-3 pl-2">
            <svg
              viewBox="0 0 96 96"
              className="shrink-0 opacity-85"
              style={{ width: isA5 ? '64px' : '84px', height: isA5 ? '64px' : '84px' }}
              aria-hidden="true"
            >
              <circle cx="48" cy="48" r="43" fill="none" stroke="#b45309" strokeWidth="1.8" />
              <circle
                cx="48"
                cy="48"
                r="37"
                fill="none"
                stroke="#b45309"
                strokeWidth="0.9"
                strokeDasharray="3 2"
              />
              <circle cx="48" cy="48" r="24" fill="none" stroke="#991b1b" strokeWidth="1.1" />
              <polygon
                points="48,32 51.6,41.6 62,42 53.8,48.3 56.6,58.2 48,52.4 39.4,58.2 42.2,48.3 34,42 44.4,41.6"
                fill="#b45309"
                fillOpacity="0.85"
              />
              <text
                x="48"
                y="21"
                textAnchor="middle"
                fontSize="6.5"
                fontWeight="700"
                fill="#991b1b"
                letterSpacing="0.8"
              >
                CHỨNG NHẬN
              </text>
              <text
                x="48"
                y="80"
                textAnchor="middle"
                fontSize="6.2"
                fontWeight="700"
                fill="#991b1b"
                letterSpacing="0.7"
              >
                CHÍNH THỨC
              </text>
            </svg>

            <div className={`text-left text-slate-600 leading-snug pb-1 ${isA5 ? 'text-[9.5px]' : 'text-[11px]'}`}>
              {officialAward && <div className="font-bold text-[#991b1b]">{officialAward}</div>}
              <div>Lưu sổ cấp GCN: {docNumber}</div>
            </div>
          </div>

          {/* Right: Signer Approval Block (Typed via Keyboard) */}
          <div className="col-span-6 flex flex-col items-center text-center">
            <div
              className={`uppercase font-bold tracking-[0.03em] text-slate-950 ${
                isA5 ? 'text-[11px]' : 'text-[13.5px]'
              }`}
            >
              {signerTitle || 'HIỆU TRƯỞNG'}
            </div>
            <div className={`italic text-slate-600 ${isA5 ? 'text-[9.5px]' : 'text-[11px]'}`}>
              (Ký tên và đóng dấu)
            </div>
            <div style={{ height: isA5 ? '42px' : '64px' }} />
            <div
              className={`font-bold text-slate-950 ${
                isA5 ? 'text-[12px]' : 'text-[15px]'
              }`}
            >
              {signerName.trim() ? signerName.trim() : '........................................'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * Formal Score Slip ("Phiếu báo điểm cá nhân") Sheet
 */
const ScoreSlipSheet: React.FC<{
  item: PrintableDocumentItem;
  config: AgencyPrintConfig;
  paperSize: PrintPaperSize;
  signerTitle: string;
  signerName: string;
  dateLine: string;
  docNumber: string;
  customNote: string;
}> = ({
  item,
  config,
  paperSize,
  signerTitle,
  signerName,
  dateLine,
  docNumber,
  customNote,
}) => {
  const isA5 = paperSize === 'a5_landscape';
  const isLandscape = paperSize !== 'a4_portrait';
  const dim = PAPER_DIMENSIONS[paperSize];
  const cleanExamTitle = sanitizeCertificateExamTitle(item.examTitle);
  const cleanScoreNote = sanitizeCertificateText(
    customNote || item.proctorNotes || ''
  );

  const startFormatted = item.startTime
    ? new Date(item.startTime).toLocaleString('vi-VN')
    : '---';
  const submitFormatted = item.submitTime
    ? new Date(item.submitTime).toLocaleString('vi-VN')
    : '---';

  const statusLabel = item.disqualified
    ? 'ĐÌNH CHỈ THI'
    : item.passed
    ? 'ĐẠT YÊU CẦU'
    : 'CHƯA ĐẠT';

  return (
    <div
      className="relative bg-white text-slate-950 overflow-hidden box-border mx-auto border border-slate-300"
      style={{
        width: `${dim.widthPx}px`,
        height: `${dim.heightPx}px`,
        padding: isA5 ? '22px 28px' : isLandscape ? '30px 44px' : '38px 34px',
      }}
    >
      <div className="h-full flex flex-col justify-between font-official-serif">
        {/* 1. Administrative Decree 30 Header */}
        <AdministrativeHeader
          parentAgency={config.parentAgency}
          schoolName={config.schoolName}
          docNumber={docNumber}
          dateLine={dateLine}
          paperSize={paperSize}
        />

        {/* 2. Title */}
        <div className={`text-center ${isA5 ? 'my-1.5' : 'my-3'}`}>
          <h1
            className={`font-bold uppercase tracking-[0.04em] text-slate-950 ${
              isA5 ? 'text-[17px]' : 'text-[22px]'
            }`}
          >
            PHIẾU BÁO ĐIỂM KẾT QUẢ THI TRỰC TUYẾN
          </h1>
          <svg
            viewBox="0 0 220 6"
            className="mx-auto mt-1"
            style={{ width: isA5 ? '130px' : '180px', height: '5px' }}
            aria-hidden="true"
          >
            <rect x="0" y="1.5" width="220" height="1.6" fill="#1e293b" />
          </svg>
          <p className={`font-semibold text-indigo-950 mt-1.5 ${isA5 ? 'text-[11px]' : 'text-[13.5px]'}`}>
            Kỳ thi: {cleanExamTitle}
            {item.examCode ? ` (Mã: ${item.examCode})` : ''}
          </p>
          <p className={`text-slate-600 ${isA5 ? 'text-[10px]' : 'text-[12px]'}`}>
            {item.subject ? `Môn: ${item.subject}` : ''}
            {item.grade ? ` · Khối ${item.grade}` : ''}
            {item.academicYearName ? ` · ${item.academicYearName}` : ''}
          </p>
        </div>

        {/* 3. Student Metadata + Score Highlights */}
        <div className={`space-y-3 ${isA5 ? 'text-[11px]' : 'text-[13px]'}`}>
          {/* Candidate Info Table */}
          <table className="w-full border-collapse border border-slate-400">
            <tbody>
              <tr>
                <td className="border border-slate-300 bg-slate-50 px-3 py-1.5 font-semibold text-slate-700 w-[18%]">
                  Họ và tên:
                </td>
                <td className="border border-slate-300 px-3 py-1.5 font-bold uppercase text-slate-950 w-[34%]">
                  {item.recipientName}
                </td>
                <td className="border border-slate-300 bg-slate-50 px-3 py-1.5 font-semibold text-slate-700 w-[18%]">
                  Mã học sinh:
                </td>
                <td className="border border-slate-300 px-3 py-1.5 font-mono font-bold text-slate-900 w-[30%]">
                  {item.studentCode || '---'}
                </td>
              </tr>
              <tr>
                <td className="border border-slate-300 bg-slate-50 px-3 py-1.5 font-semibold text-slate-700">
                  Lớp:
                </td>
                <td className="border border-slate-300 px-3 py-1.5 font-semibold text-slate-900">
                  {item.className || '---'}
                </td>
                <td className="border border-slate-300 bg-slate-50 px-3 py-1.5 font-semibold text-slate-700">
                  Phòng thi:
                </td>
                <td className="border border-slate-300 px-3 py-1.5 text-slate-900">
                  {item.roomName || 'Theo danh sách kỳ thi'}
                </td>
              </tr>
              <tr>
                <td className="border border-slate-300 bg-slate-50 px-3 py-1.5 font-semibold text-slate-700">
                  Bắt đầu thi:
                </td>
                <td className="border border-slate-300 px-3 py-1.5 font-mono text-[90%] text-slate-800">
                  {startFormatted}
                </td>
                <td className="border border-slate-300 bg-slate-50 px-3 py-1.5 font-semibold text-slate-700">
                  Thời điểm nộp:
                </td>
                <td className="border border-slate-300 px-3 py-1.5 font-mono text-[90%] text-slate-800">
                  {submitFormatted}
                </td>
              </tr>
            </tbody>
          </table>

          {/* Official Score Result Box */}
          <div className="grid grid-cols-12 border border-slate-400">
            <div className="col-span-4 border-r border-slate-300 bg-slate-50/70 flex flex-col items-center justify-center p-3 text-center">
              <span className="uppercase font-bold text-slate-600 text-[85%] tracking-wider">
                ĐIỂM BÀI THI
              </span>
              <div
                className={`font-black tabular-nums leading-none mt-1 ${
                  item.disqualified
                    ? 'text-rose-700'
                    : item.passed
                    ? 'text-indigo-900'
                    : 'text-amber-800'
                } ${isA5 ? 'text-[26px]' : 'text-[36px]'}`}
              >
                {typeof item.score === 'number' ? item.score.toFixed(1) : '---'}
                <span className="text-[45%] font-semibold text-slate-500">
                  {' '}
                  / {item.totalScore ?? 10}
                </span>
              </div>
              <span
                className={`mt-1.5 font-bold uppercase text-[82%] ${
                  item.disqualified
                    ? 'text-rose-700'
                    : item.passed
                    ? 'text-emerald-800'
                    : 'text-rose-700'
                }`}
              >
                {statusLabel}
              </span>
            </div>

            <div className="col-span-8">
              <table className="w-full h-full border-collapse">
                <tbody>
                  <tr>
                    <td className="border-b border-r border-slate-300 bg-slate-50 px-3 py-1.5 font-semibold text-slate-700 w-[38%]">
                      Xếp loại học lực:
                    </td>
                    <td className="border-b border-slate-300 px-3 py-1.5 font-bold text-slate-950">
                      {item.classification || '---'}
                      {item.rankLabel ? ` · ${item.rankLabel}` : ''}
                    </td>
                  </tr>
                  <tr>
                    <td className="border-b border-r border-slate-300 bg-slate-50 px-3 py-1.5 font-semibold text-slate-700">
                      Số câu đã trả lời:
                    </td>
                    <td className="border-b border-slate-300 px-3 py-1.5 font-mono font-semibold text-slate-900">
                      {item.answeredCount !== undefined && item.totalQuestions !== undefined
                        ? `${item.answeredCount} / ${item.totalQuestions} câu`
                        : 'Đã ghi nhận đủ bài thi'}
                    </td>
                  </tr>
                  <tr>
                    <td className="border-b border-r border-slate-300 bg-slate-50 px-3 py-1.5 font-semibold text-slate-700">
                      Giám sát an ninh:
                    </td>
                    <td className="border-b border-slate-300 px-3 py-1.5 font-semibold">
                      {(item.violationCount ?? 0) === 0 ? (
                        <span className="text-emerald-800">0 vi phạm (Hợp lệ)</span>
                      ) : (
                        <span className="text-rose-700">{item.violationCount} sự kiện ghi nhận</span>
                      )}
                    </td>
                  </tr>
                  <tr>
                    <td className="border-r border-slate-300 bg-slate-50 px-3 py-1.5 font-semibold text-slate-700">
                      Ghi chú / Nhận xét:
                    </td>
                    <td className="px-3 py-1.5 text-slate-800 italic">
                      {cleanScoreNote || 'Hoàn thành bài thi theo đúng quy chế.'}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* 4. Signatures Row */}
        <div
          className={`grid grid-cols-12 text-center pt-2 ${
            isA5 ? 'text-[10.5px]' : 'text-[12.5px]'
          }`}
        >
          <div className="col-span-6 flex flex-col items-center">
            <div className="uppercase font-bold text-slate-900">THÍ SINH / PHỤ HUYNH XÁC NHẬN</div>
            <div className="italic text-slate-500 text-[85%]">(Hoặc Thư ký Hội đồng thi)</div>
            <div style={{ height: isA5 ? '38px' : '58px' }} />
            <div className="font-semibold text-slate-800">{item.recipientName}</div>
          </div>

          <div className="col-span-6 flex flex-col items-center">
            <div className="uppercase font-bold text-slate-950">
              {signerTitle || 'HIỆU TRƯỞNG'}
            </div>
            <div className="italic text-slate-500 text-[85%]">(Ký tên và đóng dấu)</div>
            <div style={{ height: isA5 ? '38px' : '58px' }} />
            <div className="font-bold text-slate-950">
              {signerName.trim() ? signerName.trim() : '........................................'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const OfficialPrintModal: React.FC<OfficialPrintModalProps> = ({
  isOpen,
  onClose,
  initialMode,
  items,
  initialIndex = 0,
  readOnlyStudentView = false,
  allowModeSwitch = true,
  contextTitle,
}) => {
  const { agencyConfig, updateAgencyConfig, currentUser } = useApp();

  const canSaveGlobalDefaults =
    !readOnlyStudentView &&
    (currentUser?.role === 'super_admin' ||
      currentUser?.role === 'admin' ||
      currentUser?.role === 'teacher');

  const [docMode, setDocMode] = useState<OfficialDocumentKind>(initialMode);
  const [paperSize, setPaperSize] = useState<PrintPaperSize>(
    initialMode === 'certificate' ? 'a4_landscape' : 'a4_portrait'
  );
  const [activeIndex, setActiveIndex] = useState<number>(initialIndex);
  const [batchPrintAll, setBatchPrintAll] = useState<boolean>(false);

  // Editable Administrative Header & Signer fields
  const [parentAgency, setParentAgency] = useState(agencyConfig.parentAgency);
  const [schoolName, setSchoolName] = useState(agencyConfig.schoolName);
  const [locationName, setLocationName] = useState(agencyConfig.locationName);
  const [signerTitle, setSignerTitle] = useState(agencyConfig.defaultSignerTitle);
  const [signerName, setSignerName] = useState(agencyConfig.defaultSignerName);
  const [signDate, setSignDate] = useState(() => new Date().toISOString().slice(0, 10));

  // Certificate-specific editable text
  const [certificateTitle, setCertificateTitle] = useState('GIẤY CHỨNG NHẬN');
  const [certificateSubtitle, setCertificateSubtitle] = useState(() =>
    buildDefaultCertificateSubtitle(agencyConfig.schoolName)
  );
  const [isSubtitleManuallyEdited, setIsSubtitleManuallyEdited] = useState(false);
  const [customDocNumber, setCustomDocNumber] = useState('');
  const [customAchievementText, setCustomAchievementText] = useState('');
  const [customScoreNote, setCustomScoreNote] = useState('');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Preview stage responsive scaling
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const [previewScale, setPreviewScale] = useState<number>(0.72);
  const [portalEl, setPortalEl] = useState<HTMLElement | null>(null);

  // Sync state when modal opens
  useEffect(() => {
    if (!isOpen) return;
    setDocMode(initialMode);
    setPaperSize(initialMode === 'certificate' ? 'a4_landscape' : 'a4_portrait');
    setActiveIndex(Math.min(Math.max(0, initialIndex), Math.max(0, items.length - 1)));
    setBatchPrintAll(false);
    setParentAgency(agencyConfig.parentAgency);
    setSchoolName(agencyConfig.schoolName);
    setLocationName(agencyConfig.locationName);
    setSignerTitle(agencyConfig.defaultSignerTitle);
    setSignerName(agencyConfig.defaultSignerName);
    setIsSubtitleManuallyEdited(false);
    setCertificateSubtitle(buildDefaultCertificateSubtitle(agencyConfig.schoolName));
    setSavedNotice(null);
  }, [isOpen, initialMode, initialIndex, items.length, agencyConfig]);

  // Keep certificate subtitle automatically synced with the entered school name unless manually customized
  useEffect(() => {
    if (!isOpen || isSubtitleManuallyEdited) return;
    setCertificateSubtitle(buildDefaultCertificateSubtitle(schoolName));
  }, [isOpen, schoolName, isSubtitleManuallyEdited]);

  const currentItem = items[activeIndex] || items[0];

  useEffect(() => {
    if (!currentItem) return;
    const sanitizedCustom = sanitizeCertificateText(currentItem.customAchievementText);
    setCustomAchievementText(sanitizedCustom || buildDefaultAchievementText(currentItem));
    setCustomScoreNote(currentItem.proctorNotes || '');
    setCustomDocNumber('');
  }, [currentItem?.id, activeIndex]);

  // Ensure if user switches to certificate mode while on a4_portrait, automatically move to a4_landscape
  useEffect(() => {
    if (docMode === 'certificate' && paperSize === 'a4_portrait') {
      setPaperSize('a4_landscape');
    }
  }, [docMode, paperSize]);

  // Create/mount print portal root + toggle body class while open
  useEffect(() => {
    if (!isOpen) return;
    document.body.classList.add('official-print-open');
    let el = document.getElementById('official-print-root');
    if (!el) {
      el = document.createElement('div');
      el.id = 'official-print-root';
      document.body.appendChild(el);
    }
    setPortalEl(el);

    return () => {
      document.body.classList.remove('official-print-open');
    };
  }, [isOpen]);

  // Auto-scale preview to fit available modal viewport cleanly
  useEffect(() => {
    if (!isOpen) return;
    const recalc = () => {
      const container = previewContainerRef.current;
      if (!container) return;
      const dim = PAPER_DIMENSIONS[paperSize];
      const availW = Math.max(300, container.clientWidth - 40);
      const availH = Math.max(240, container.clientHeight - 40);
      const scaleW = availW / dim.widthPx;
      const scaleH = availH / dim.heightPx;
      setPreviewScale(Math.min(scaleW, scaleH, 1));
    };
    recalc();
    const ro = new ResizeObserver(recalc);
    if (previewContainerRef.current) ro.observe(previewContainerRef.current);
    window.addEventListener('resize', recalc);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', recalc);
    };
  }, [isOpen, paperSize]);

  const effectiveConfig: AgencyPrintConfig = useMemo(
    () => ({
      parentAgency: parentAgency.trim() || initialAgencyPrintConfig.parentAgency,
      schoolName: schoolName.trim() || initialAgencyPrintConfig.schoolName,
      locationName: locationName.trim() || initialAgencyPrintConfig.locationName,
      defaultSignerTitle: signerTitle.trim() || 'HIỆU TRƯỞNG',
      defaultSignerName: signerName,
      scoreSlipDocPrefix: agencyConfig.scoreSlipDocPrefix || 'PĐ-THPTHTP',
      certificateDocPrefix: agencyConfig.certificateDocPrefix || 'GCN-THPTHTP',
    }),
    [parentAgency, schoolName, locationName, signerTitle, signerName, agencyConfig]
  );

  const dateLine = useMemo(
    () => formatVietnameseDateLine(effectiveConfig.locationName, signDate),
    [effectiveConfig.locationName, signDate]
  );

  if (!isOpen || !currentItem) return null;

  const getDocNumberForIndex = (item: PrintableDocumentItem, idx: number) => {
    if (!batchPrintAll && customDocNumber.trim()) return customDocNumber.trim();
    if (item.docNumber) return item.docNumber;
    const prefix =
      docMode === 'certificate'
        ? effectiveConfig.certificateDocPrefix
        : effectiveConfig.scoreSlipDocPrefix;
    return `${String(idx + 1).padStart(2, '0')}/${prefix}`;
  };

  const handleSaveGlobalConfig = () => {
    updateAgencyConfig({
      parentAgency: effectiveConfig.parentAgency,
      schoolName: effectiveConfig.schoolName,
      locationName: effectiveConfig.locationName,
      defaultSignerTitle: effectiveConfig.defaultSignerTitle,
      defaultSignerName: effectiveConfig.defaultSignerName,
    });
    setSavedNotice('Đã lưu tên cơ quan, trường và người ký mặc định cho toàn hệ thống!');
    setTimeout(() => setSavedNotice(null), 4000);
  };

  const handleResetAgencyDefaults = () => {
    setParentAgency(initialAgencyPrintConfig.parentAgency);
    setSchoolName(initialAgencyPrintConfig.schoolName);
    setLocationName(initialAgencyPrintConfig.locationName);
    setSignerTitle(initialAgencyPrintConfig.defaultSignerTitle);
    setSignerName(initialAgencyPrintConfig.defaultSignerName);
    setIsSubtitleManuallyEdited(false);
    setCertificateSubtitle(
      buildDefaultCertificateSubtitle(initialAgencyPrintConfig.schoolName)
    );
  };

  const dim = PAPER_DIMENSIONS[paperSize];
  const itemsToPrint = batchPrintAll ? items : [currentItem];

  const renderSheet = (item: PrintableDocumentItem, idx: number) => {
    const docNum = getDocNumberForIndex(item, batchPrintAll ? idx : activeIndex);
    const achText =
      !batchPrintAll && customAchievementText.trim()
        ? customAchievementText
        : item.customAchievementText || buildDefaultAchievementText(item);
    const noteText = !batchPrintAll ? customScoreNote : item.proctorNotes || '';

    if (docMode === 'certificate') {
      return (
        <CertificateSheet
          item={item}
          config={effectiveConfig}
          paperSize={paperSize}
          certificateTitle={certificateTitle}
          certificateSubtitle={certificateSubtitle}
          achievementText={achText}
          signerTitle={signerTitle}
          signerName={signerName}
          dateLine={dateLine}
          docNumber={docNum}
        />
      );
    }

    return (
      <ScoreSlipSheet
        item={item}
        config={effectiveConfig}
        paperSize={paperSize}
        signerTitle={signerTitle}
        signerName={signerName}
        dateLine={dateLine}
        docNumber={docNum}
        customNote={noteText}
      />
    );
  };

  const printPortalContent = portalEl
    ? createPortal(
        <>
          <style>{`
            @page {
              size: ${dim.cssSize};
              margin: 0mm;
            }
          `}</style>
          <div>
            {itemsToPrint.map((item, idx) => (
              <div
                key={item.id + '-' + idx}
                style={{
                  pageBreakAfter: idx < itemsToPrint.length - 1 ? 'always' : 'auto',
                  breakAfter: idx < itemsToPrint.length - 1 ? 'page' : 'auto',
                }}
              >
                {renderSheet(item, idx)}
              </div>
            ))}
          </div>
        </>,
        portalEl
      )
    : null;

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-xs p-2 sm:p-4 no-print">
        <div className="bg-white rounded-2xl w-full max-w-[1400px] h-[94vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
          {/* Top Bar */}
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                {docMode === 'certificate' ? (
                  <Award className="w-5 h-5" />
                ) : (
                  <FileText className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                  {docMode === 'certificate'
                    ? 'Thiết Kế & In Giấy Chứng Nhận Hành Chính'
                    : 'Thiết Kế & In Phiếu Báo Điểm Cá Nhân'}
                </h3>
                <p className="text-[11px] text-slate-500 truncate">
                  {contextTitle
                    ? sanitizeCertificateText(contextTitle)
                    : `${effectiveConfig.parentAgency} · ${effectiveConfig.schoolName}`}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {allowModeSwitch && !readOnlyStudentView && (
                <div className="inline-flex items-center bg-white border border-slate-200 rounded-xl p-1 gap-1">
                  <button
                    type="button"
                    onClick={() => setDocMode('certificate')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
                      docMode === 'certificate'
                        ? 'bg-amber-600 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    Giấy Chứng Nhận
                  </button>
                  <button
                    type="button"
                    onClick={() => setDocMode('score_slip')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
                      docMode === 'score_slip'
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    Phiếu Điểm
                  </button>
                </div>
              )}

              {/* Paper Size Quick Toggle */}
              <div className="inline-flex items-center bg-white border border-slate-200 rounded-xl p-1 gap-1">
                <button
                  type="button"
                  onClick={() => setPaperSize('a4_landscape')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
                    paperSize === 'a4_landscape'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  A4 Ngang
                </button>
                <button
                  type="button"
                  onClick={() => setPaperSize('a5_landscape')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
                    paperSize === 'a5_landscape'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  A5 Ngang
                </button>
                {docMode === 'score_slip' && (
                  <button
                    type="button"
                    onClick={() => setPaperSize('a4_portrait')}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
                      paperSize === 'a4_portrait'
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    A4 Dọc
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => window.print()}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-4 h-4" />
                <span>
                  {batchPrintAll && items.length > 1
                    ? `In Hàng Loạt (${items.length} bản · ${dim.shortLabel})`
                    : `In / Lưu PDF (${dim.shortLabel})`}
                </span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer"
                aria-label="Đóng cửa sổ in"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Main Split Workspace */}
          <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
            {/* Left Settings Sidebar (Hidden for Student read-only mode) */}
            {!readOnlyStudentView && (
              <div className="w-full lg:w-[375px] shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200 bg-white overflow-y-auto p-4 space-y-5">
                {savedNotice && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{savedNotice}</span>
                  </div>
                )}

                {/* Record Switcher / Batch Mode */}
                {items.length > 1 && (
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-indigo-600" />
                        Chọn bản ghi ({activeIndex + 1}/{items.length})
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={activeIndex === 0}
                          onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
                          className="p-1 rounded border border-slate-200 bg-white text-slate-600 disabled:opacity-40 cursor-pointer"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={activeIndex === items.length - 1}
                          onClick={() =>
                            setActiveIndex((i) => Math.min(items.length - 1, i + 1))
                          }
                          className="p-1 rounded border border-slate-200 bg-white text-slate-600 disabled:opacity-40 cursor-pointer"
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <select
                      value={activeIndex}
                      onChange={(e) => setActiveIndex(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-200 rounded-lg text-slate-800 cursor-pointer"
                    >
                      {items.map((it, i) => (
                        <option key={it.id + '-' + i} value={i}>
                          {i + 1}. {it.recipientName}
                          {it.className ? ` (${it.className})` : ''}
                          {it.awardTitle ? ` — ${it.awardTitle}` : ''}
                        </option>
                      ))}
                    </select>

                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={batchPrintAll}
                        onChange={(e) => setBatchPrintAll(e.target.checked)}
                        className="rounded border-slate-300 text-indigo-600"
                      />
                      <span>In hàng loạt toàn bộ {items.length} bản ghi cùng lúc</span>
                    </label>
                  </div>
                )}

                {/* 1. Adjustable Agency & School Header */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-indigo-600" />
                      Tên Cơ Quan &amp; Trường (Có thể điều chỉnh)
                    </h4>
                    <button
                      type="button"
                      onClick={handleResetAgencyDefaults}
                      className="text-[11px] font-semibold text-slate-500 hover:text-indigo-600 inline-flex items-center gap-1 cursor-pointer"
                      title="Khôi phục tên cơ quan mặc định"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Mặc định
                    </button>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Cơ quan chủ quản
                    </label>
                    <input
                      type="text"
                      value={parentAgency}
                      onChange={(e) => setParentAgency(e.target.value)}
                      placeholder="VD: SỞ GD&ĐT VĨNH LONG"
                      className="w-full px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Tên đơn vị / Trường học
                    </label>
                    <input
                      type="text"
                      value={schoolName}
                      onChange={(e) => setSchoolName(e.target.value)}
                      placeholder="VD: TRƯỜNG TRUNG HỌC PHỔ THÔNG HUỲNH TẤN PHÁT"
                      className="w-full px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Địa danh ký
                      </label>
                      <input
                        type="text"
                        value={locationName}
                        onChange={(e) => setLocationName(e.target.value)}
                        placeholder="Vĩnh Long"
                        className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Ngày ký duyệt
                      </label>
                      <input
                        type="date"
                        value={signDate}
                        onChange={(e) => setSignDate(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>
                </div>

                {/* 2. Signer Approval Input (Keyboard Typed) */}
                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <PenTool className="w-3.5 h-3.5 text-amber-600" />
                    Người Ký Duyệt (Nhập từ bàn phím)
                  </h4>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Chức danh người ký
                    </label>
                    <input
                      type="text"
                      value={signerTitle}
                      onChange={(e) => setSignerTitle(e.target.value)}
                      placeholder="VD: HIỆU TRƯỞNG hoặc TM. BAN TỔ CHỨC"
                      className="w-full px-3 py-1.5 text-xs font-bold uppercase bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Họ và tên người ký duyệt
                    </label>
                    <input
                      type="text"
                      value={signerName}
                      onChange={(e) => setSignerName(e.target.value)}
                      placeholder="Nhập trực tiếp họ tên người ký từ bàn phím..."
                      className="w-full px-3 py-1.5 text-xs font-semibold bg-amber-50/50 border border-amber-300 rounded-lg text-slate-900 focus:outline-none focus:border-amber-600"
                    />
                  </div>

                  {canSaveGlobalDefaults && (
                    <button
                      type="button"
                      onClick={handleSaveGlobalConfig}
                      className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition-colors"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Lưu cơ quan &amp; người ký làm mặc định</span>
                    </button>
                  )}
                </div>

                {/* 3. Document Content Details */}
                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                    Nội Dung Văn Bản In
                  </h4>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Số văn bản (Để trống sẽ tự đánh số thứ tự)
                    </label>
                    <input
                      type="text"
                      value={customDocNumber}
                      onChange={(e) => setCustomDocNumber(e.target.value)}
                      placeholder={getDocNumberForIndex(currentItem, activeIndex)}
                      className="w-full px-3 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  {docMode === 'certificate' ? (
                    <>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Tên văn bằng / Chứng nhận
                        </label>
                        <input
                          type="text"
                          value={certificateTitle}
                          onChange={(e) => setCertificateTitle(e.target.value)}
                          className="w-full px-3 py-1.5 text-xs font-bold uppercase bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Tiêu đề phụ
                        </label>
                        <input
                          type="text"
                          value={certificateSubtitle}
                          onChange={(e) => {
                            setIsSubtitleManuallyEdited(true);
                            setCertificateSubtitle(e.target.value);
                          }}
                          className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Nội dung chứng nhận thành tích
                        </label>
                        <textarea
                          rows={3}
                          value={customAchievementText}
                          onChange={(e) => setCustomAchievementText(e.target.value)}
                          disabled={batchPrintAll}
                          className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-indigo-500 disabled:opacity-60"
                        />
                      </div>
                    </>
                  ) : (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Ghi chú / Nhận xét trên phiếu điểm
                      </label>
                      <textarea
                        rows={2}
                        value={customScoreNote}
                        onChange={(e) => setCustomScoreNote(e.target.value)}
                        placeholder="Hoàn thành bài thi theo đúng quy chế."
                        disabled={batchPrintAll}
                        className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-indigo-500 disabled:opacity-60"
                      />
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Right Live Scaled Sheet Preview Canvas */}
            <div
              ref={previewContainerRef}
              className="flex-1 bg-slate-200/80 overflow-auto flex flex-col items-center justify-center p-4 relative"
            >
              <div className="mb-2 text-[11px] font-semibold text-slate-600 flex items-center gap-2 shrink-0">
                <span>Khổ giấy: {dim.label}</span>
                <span aria-hidden="true">·</span>
                <span>Tỷ lệ hiển thị {Math.round(previewScale * 100)}%</span>
                {batchPrintAll && items.length > 1 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-indigo-700 font-bold">
                      Sẵn sàng in hàng loạt {items.length} trang
                    </span>
                  </>
                )}
              </div>

              <div
                className="shadow-2xl bg-white origin-center shrink-0"
                style={{
                  width: `${dim.widthPx * previewScale}px`,
                  height: `${dim.heightPx * previewScale}px`,
                }}
              >
                <div
                  style={{
                    width: `${dim.widthPx}px`,
                    height: `${dim.heightPx}px`,
                    transform: `scale(${previewScale})`,
                    transformOrigin: 'top left',
                  }}
                >
                  {renderSheet(currentItem, activeIndex)}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      {printPortalContent}
    </>
  );
};
