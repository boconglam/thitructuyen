import * as XLSX from 'xlsx';
import { Question, QuestionDifficulty } from '../types';

// Export arbitrary data array to an Excel (.xlsx) file
export function exportToExcel(data: any[], fileName: string, sheetName: string = 'Sheet1') {
  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);

  // Auto-fit column widths
  const range = XLSX.utils.decode_range(worksheet['!ref'] || 'A1');
  const colWidths = [];
  for (let C = range.s.c; C <= range.e.c; ++C) {
    let maxWidth = 12;
    for (let R = range.s.r; R <= range.e.r; ++R) {
      const cell = worksheet[XLSX.utils.encode_cell({ r: R, c: C })];
      if (cell && cell.v) {
        const strVal = String(cell.v);
        maxWidth = Math.max(maxWidth, Math.min(strVal.length + 3, 50));
      }
    }
    colWidths.push({ wch: maxWidth });
  }
  worksheet['!cols'] = colWidths;

  XLSX.writeFile(workbook, `${fileName}.xlsx`);
}

// Download Sample Template for Students
export function downloadStudentTemplate() {
  const sampleData = [
    {
      'Mã học sinh': 'HS2026-010',
      'Họ và tên': 'Nguyễn Văn Minh',
      'Lớp': '12A1',
      'Giới tính': 'Nam',
      'Ngày sinh': '2008-03-12',
      'Email': 'hs.minh@tdc3htp.edu.vn',
      'Số điện thoại': '0367 112 233',
      'Điện thoại phụ huynh': '0912 334 455',
      'Địa chỉ': '12 Hoàng Quốc Việt, Cầu Giấy, Hà Nội',
    },
    {
      'Mã học sinh': 'HS2026-011',
      'Họ và tên': 'Phạm Thùy Linh',
      'Lớp': '12A2',
      'Giới tính': 'Nữ',
      'Ngày sinh': '2008-09-18',
      'Email': 'hs.linh@tdc3htp.edu.vn',
      'Số điện thoại': '0388 990 011',
      'Điện thoại phụ huynh': '0903 221 100',
      'Địa chỉ': '45 Xuân Thủy, Cầu Giấy, Hà Nội',
    },
  ];
  exportToExcel(sampleData, 'Mau_Nhap_Hoc_Sinh_TDC3HTP', 'DanhSachHocSinh');
}

// Download Sample Template for Teachers
export function downloadTeacherTemplate() {
  const sampleData = [
    {
      'Mã giáo viên': 'GV-010',
      'Họ và tên': 'Hoàng Đình Khiêm',
      'Giới tính': 'Nam',
      'Bộ môn': 'Hóa học',
      'Email': 'khiem.hd@tdc3htp.edu.vn',
      'Số điện thoại': '0912 998 877',
      'Chủ nhiệm lớp': '12A1',
      'Danh sách lớp dạy': '12A1, 12A2, 11A1',
    },
    {
      'Mã giáo viên': 'GV-011',
      'Họ và tên': 'Vũ Thị Minh Nguyệt',
      'Giới tính': 'Nữ',
      'Bộ môn': 'Sinh học',
      'Email': 'nguyet.vtm@tdc3htp.edu.vn',
      'Số điện thoại': '0988 223 344',
      'Chủ nhiệm lớp': '',
      'Danh sách lớp dạy': '12A1, 12D1',
    },
  ];
  exportToExcel(sampleData, 'Mau_Nhap_Giao_Vien_TDC3HTP', 'DanhSachGiaoVien');
}

// Download Sample Template for Question Bank
export function downloadQuestionTemplate() {
  const sampleData = [
    {
      'Mã câu hỏi': 'MATH12-SAMPLE1',
      'Môn học': 'Toán học',
      'Khối': 12,
      'Chuyên đề': 'Khảo sát hàm số',
      'Mức độ': 'Thông hiểu', // Nhận biết, Thông hiểu, Vận dụng, Vận dụng cao
      'Nội dung câu hỏi': 'Hàm số y = x^3 - 3x có bao nhiêu điểm cực trị?',
      'Đáp án A': '0',
      'Đáp án B': '1',
      'Đáp án C': '2',
      'Đáp án D': '3',
      'Đáp án đúng': 'C', // A, B, C, D hoặc chỉ số 0, 1, 2, 3
      'Lời giải chi tiết': 'y\' = 3x^2 - 3 = 0 <=> x = ±1. Do y\' đổi dấu qua 2 nghiệm phân biệt nên có 2 cực trị.',
      'Điểm': 1,
    },
    {
      'Mã câu hỏi': 'INFO12-SAMPLE1',
      'Môn học': 'Tin học',
      'Khối': 12,
      'Chuyên đề': 'An toàn thông tin',
      'Mức độ': 'Nhận biết',
      'Nội dung câu hỏi': 'Giao thức nào cung cấp kênh truyền dữ liệu bảo mật bằng cách mã hóa giữa máy khách và máy chủ web?',
      'Đáp án A': 'HTTP',
      'Đáp án B': 'HTTPS',
      'Đáp án C': 'FTP',
      'Đáp án D': 'SMTP',
      'Đáp án đúng': 'B',
      'Lời giải chi tiết': 'HTTPS (Hypertext Transfer Protocol Secure) sử dụng chứng chỉ SSL/TLS để mã hóa dữ liệu.',
      'Điểm': 1,
    },
  ];
  exportToExcel(sampleData, 'Mau_Nhap_Ngan_Hang_Cau_Hoi_TDC3HTP', 'NganHangCauHoi');
}

// Download Sample Template for Classes
export function downloadClassTemplate() {
  const sampleData = [
    {
      'Tên lớp': '12A3',
      'Khối': 12,
      'Điểm trường': 'Điểm chính',
      'Phòng học': 'Phòng 305 - Khu A',
      'Sĩ số': 40,
      'Sĩ số chốt': 40,
      'GVCN': 'Trần Thị Mai',
    },
    {
      'Tên lớp': '11A2',
      'Khối': 11,
      'Điểm trường': 'Phân hiệu',
      'Phòng học': 'Phòng 202 - Khu B',
      'Sĩ số': 38,
      'Sĩ số chốt': 38,
      'GVCN': 'Lê Văn Nam',
    },
  ];
  exportToExcel(sampleData, 'Mau_Nhap_Danh_Sach_Lop_TDC3HTP', 'DanhSachLop');
}

export const QUESTION_DIFFICULTY_LABELS: Record<QuestionDifficulty, string> = {
  easy: 'Nhận biết',
  medium: 'Thông hiểu',
  hard: 'Vận dụng',
  expert: 'Vận dụng cao',
};

export function normalizeQuestionDifficulty(rawVal: unknown): QuestionDifficulty {
  const s = String(rawVal ?? '')
    .trim()
    .toLowerCase();
  if (!s) return 'medium';
  if (s === 'easy' || s.includes('nhận biết') || s.includes('dễ')) return 'easy';
  if (
    s === 'expert' ||
    s.includes('vận dụng cao') ||
    s.includes('vd cao') ||
    s.includes('khó nhất') ||
    s.includes('giỏi')
  ) {
    return 'expert';
  }
  if (s === 'hard' || s.includes('vận dụng') || s.includes('khá') || s.includes('khó')) {
    return 'hard';
  }
  if (s === 'medium' || s.includes('thông hiểu') || s.includes('trung bình')) return 'medium';
  return 'medium';
}

export function parseQuestionCorrectAnswers(rawVal: unknown): string[] {
  const raw = String(rawVal ?? 'A').trim().toUpperCase();
  if (!raw) return ['0'];
  const tokens = raw
    .split(/[;,|\s]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const mapped = tokens
    .map((t): string | null => {
      if (t === 'A' || t === '0') return '0';
      if (t === 'B' || t === '1') return '1';
      if (t === 'C' || t === '2') return '2';
      if (t === 'D' || t === '3') return '3';
      return null;
    })
    .filter((v): v is string => v !== null);

  return mapped.length > 0 ? Array.from(new Set(mapped)) : ['0'];
}

export function formatQuestionCorrectLetters(correctAnswers: string[]): string {
  const letters = (correctAnswers || []).map((ans) => {
    const trimmed = String(ans).trim().toUpperCase();
    if (trimmed === '0' || trimmed === 'A') return 'A';
    if (trimmed === '1' || trimmed === 'B') return 'B';
    if (trimmed === '2' || trimmed === 'C') return 'C';
    if (trimmed === '3' || trimmed === 'D') return 'D';
    return trimmed;
  });
  return letters.length > 0 ? letters.join('; ') : 'A';
}

export function formatQuestionsForExcel(questions: Question[]) {
  return questions.map((q, idx) => ({
    'STT': idx + 1,
    'Mã câu hỏi': q.code,
    'Môn học': q.subject,
    'Khối': q.grade,
    'Chuyên đề': q.topic,
    'Mức độ': QUESTION_DIFFICULTY_LABELS[q.difficulty] || q.difficulty,
    'Nội dung câu hỏi': q.content,
    'Đáp án A': q.options?.[0] || '',
    'Đáp án B': q.options?.[1] || '',
    'Đáp án C': q.options?.[2] || '',
    'Đáp án D': q.options?.[3] || '',
    'Đáp án đúng': formatQuestionCorrectLetters(q.correctAnswers),
    'Lời giải chi tiết': q.explanation || '',
    'Điểm': q.points,
    'Từ khóa': (q.tags || []).join(', '),
    'Ngày tạo': q.createdAt,
  }));
}

export function parseQuestionsFromRows(
  rows: Record<string, any>[],
  fallbackSubject = 'Toán học'
): Omit<Question, 'id' | 'createdAt' | 'createdBy'>[] {
  const nonEmptyRows = rows.filter((row) =>
    Object.values(row || {}).some((val) => String(val ?? '').trim() !== '')
  );

  return nonEmptyRows.map((row, idx) => {
    const pick = (...keys: string[]) => {
      for (const k of keys) {
        if (row[k] !== undefined && String(row[k]).trim() !== '') {
          return String(row[k]).trim();
        }
      }
      return '';
    };

    const code =
      pick('Mã câu hỏi', 'Mã', 'code', 'Code') || `Q-IMP-${Date.now().toString().slice(-4)}-${idx + 1}`;
    const subject = pick('Môn học', 'Môn', 'subject', 'Subject') || fallbackSubject;

    const rawGradeStr = pick('Khối', 'Khối lớp', 'grade', 'Grade');
    const parsedGradeNum = Number(rawGradeStr.replace(/[^\d]/g, ''));
    const grade = parsedGradeNum > 0 ? parsedGradeNum : 12;

    const topic = pick('Chuyên đề', 'Chủ đề', 'topic', 'Topic') || 'Chung';
    const difficulty = normalizeQuestionDifficulty(
      pick('Mức độ', 'Mức độ phân loại', 'Phân loại', 'difficulty', 'Difficulty')
    );

    const optA = pick('Đáp án A', 'Phương án A', 'optionA') || 'Đáp án A';
    const optB = pick('Đáp án B', 'Phương án B', 'optionB') || 'Đáp án B';
    const optC = pick('Đáp án C', 'Phương án C', 'optionC') || 'Đáp án C';
    const optD = pick('Đáp án D', 'Phương án D', 'optionD') || 'Đáp án D';

    const correctAnswers = parseQuestionCorrectAnswers(
      pick('Đáp án đúng', 'Đáp án', 'correctAnswers', 'correct')
    );
    const content =
      pick('Nội dung câu hỏi', 'Nội dung', 'Câu hỏi', 'content', 'Content') ||
      `Câu hỏi trắc nghiệm số ${idx + 1}`;
    const explanation = pick('Lời giải chi tiết', 'Lời giải', 'Hướng dẫn giải', 'explanation');
    const rawPoints = Number(pick('Điểm', 'Số điểm', 'points'));
    const points = !Number.isNaN(rawPoints) && rawPoints > 0 ? rawPoints : 1;

    const rawTags = pick('Từ khóa', 'Thẻ', 'tags');
    const tags = rawTags
      ? rawTags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
      : [subject, topic];

    return {
      code,
      subject,
      grade,
      topic,
      difficulty,
      type: correctAnswers.length > 1 ? 'multiple' : 'single',
      content,
      options: [optA, optB, optC, optD],
      correctAnswers,
      explanation,
      points,
      tags,
    };
  });
}

// Parse an uploaded Excel file to Array of JSON objects
export async function parseExcelFile(file: File): Promise<any[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        const json = XLSX.utils.sheet_to_json(worksheet, { defval: '' });
        resolve(json);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = (error) => reject(error);
    reader.readAsArrayBuffer(file);
  });
}
