import { RouteDay } from '@/types';

export const INDONESIAN_DAYS = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
] as const;

export type IndonesianDay = (typeof INDONESIAN_DAYS)[number];

/**
 * Mendapatkan nama hari saat ini dalam bahasa Indonesia
 */
export const getCurrentDayName = (date: Date = new Date()): IndonesianDay => {
  return INDONESIAN_DAYS[date.getDay()];
};

/**
 * Mendapatkan shift waktu saat ini:
 * - 'pagi'  : Sebelum jam 15:00 (00:00 - 14:59)
 * - 'malam' : Jam 15:00 ke atas (15:00 - 23:59)
 */
export const getCurrentTimeOfDay = (date: Date = new Date()): 'pagi' | 'malam' => {
  const hour = date.getHours();
  return hour < 15 ? 'pagi' : 'malam';
};

/**
 * Format tanggal Indonesia lengkap yang dinamis
 * Contoh: "Jumat, 27 Nov 2026"
 */
export const getFormattedCurrentDate = (date: Date = new Date()): string => {
  const dayName = getCurrentDayName(date);
  const dayNum = date.getDate();
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'Mei',
    'Jun',
    'Jul',
    'Agu',
    'Sep',
    'Okt',
    'Nov',
    'Des',
  ];
  const monthName = months[date.getMonth()];
  const year = date.getFullYear();

  return `${dayName}, ${dayNum} ${monthName} ${year}`;
};

/**
 * Menentukan ID rute jadwal yang sesuai secara otomatis dengan hari dan jam saat ini.
 *
 * Logika Penyesuaian:
 * 1. Cek langsung hari & shift (Senin Pagi/Malam, Selasa Pagi/Malam, Rabu Pagi/Malam).
 * 2. Jika hari di luar Senin-Rabu (Kamis, Jumat, Sabtu, Minggu) pada konfigurasi 6 rute reguler:
 *    - Kamis  -> Siklus putaran 2: Senin (Pagi/Malam sesuai jam)
 *    - Jumat  -> Siklus putaran 2: Selasa (Pagi/Malam sesuai jam)
 *    - Sabtu  -> Siklus putaran 2: Rabu (Pagi/Malam sesuai jam)
 *    - Minggu -> Siklus putaran 2: Senin
 */
export const getAutoRouteIdForNow = (routes: RouteDay[], date: Date = new Date()): string => {
  if (!routes || routes.length === 0) return 'senin-malam';

  const dayIndex = date.getDay(); // 0 = Minggu, 1 = Senin, ..., 6 = Sabtu
  const timeOfDay = getCurrentTimeOfDay(date);

  const dayPrefixes: Record<number, string> = {
    1: 'senin',
    2: 'selasa',
    3: 'rabu',
    4: 'kamis',
    5: 'jumat',
    6: 'sabtu',
    0: 'minggu',
  };

  // 1. Cek kecocokan rute langsung
  const todayPrefix = dayPrefixes[dayIndex];
  const directRouteId = `${todayPrefix}-${timeOfDay}`;
  const directMatch = routes.find((r) => r.id === directRouteId);
  if (directMatch) return directMatch.id;

  // 2. Siklus mapping untuk konfigurasi 6 jadwal (Senin - Rabu)
  const cycleMap: Record<number, string> = {
    4: 'senin',
    5: 'selasa',
    6: 'rabu',
    0: 'senin',
  };

  if (cycleMap[dayIndex]) {
    const cycleRouteId = `${cycleMap[dayIndex]}-${timeOfDay}`;
    const cycleMatch = routes.find((r) => r.id === cycleRouteId);
    if (cycleMatch) return cycleMatch.id;
  }

  // 3. Fallback ke shift waktu yang sama
  const timeMatch = routes.find((r) => r.timeOfDay === timeOfDay);
  if (timeMatch) return timeMatch.id;

  return routes[0].id;
};
