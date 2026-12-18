import React, { useState, useEffect, useMemo, useRef, createContext, useContext } from 'react';
import LZString from 'lz-string';
import {
  Flag,
  Clock,
  Fuel,
  Zap,
  Gauge,
  Calendar,
  RotateCcw,
  Copy,
  Check,
  Users,
  User,
  Wrench,
  Disc,
  Timer,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Sparkles,
  MapPin,
  Radio,
  X,
  Droplets,
  Sun,
  Plus,
  Trash2,
  LayoutGrid,
  Car,
  Calculator,
  Trophy,
  SlidersHorizontal,
  Award,
  Camera,
  Pencil,
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from './lib/supabaseClient';

const STORAGE_KEY = 'ftr_pitwall_strategy_v1';
const EVENT_SIGNUPS_STORAGE_KEY = 'ftr_pitwall_event_signups_v1';
const ROOM_PIN_STORAGE_KEY = 'ftr_pitwall_room_pin_v1';
const CLIENT_INSTANCE_ID =
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `ftr-${Math.random().toString(36).slice(2, 10)}`;

const DRIVERS = [
  'Bruno Aguiar',
  'Erich Terezzino',
  'Iuri Soares',
  'Leandro Agiani',
  'Marcelo Da Silva',
  'Mauricio Chara',
  'Paulo Alonso',
  'Rafael Barison',
  'Vitor Justen',
  'Convidado 01',
  'Convidado 02',
  'ND',
];

const TIRE_CORNERS = [
  { key: 'FL', label: 'Dianteiro Esquerdo' },
  { key: 'FR', label: 'Dianteiro Direito' },
  { key: 'RL', label: 'Traseiro Esquerdo' },
  { key: 'RR', label: 'Traseiro Direito' },
];

const PIT_SCENARIOS = [
  { id: '2_tires_swap_fuel', label: '2 Pneus + Troca Piloto + Combustível' },
  { id: '4_tires_swap_fuel', label: '4 Pneus + Troca Piloto + Combustível' },
  { id: '2_tires_fuel', label: '2 Pneus + Combustível' },
  { id: '4_tires_fuel', label: '4 Pneus + Combustível' },
  { id: 'swap_fuel', label: 'Troca Piloto + Combustível' },
  { id: 'driver_swap_only', label: 'Troca Piloto' },
  { id: 'fuel_only', label: 'Combustível' },
];

const PT_MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

const LMU_OFFICIAL_WC_EVENTS_2026 = [
  { id: 'imola', wcDate: '2026-07-07', track: '4 Hours of Imola', classes: 'ELMS LMP2, LMP3, LMGT3' },
  { id: 'interlagos', wcDate: '2026-07-14', track: '6 Hours of Interlagos', classes: 'Hypercar, LMGT3' },
  { id: 'cota', wcDate: '2026-09-08', track: '6 Hours of COTA', classes: 'Hypercar, LMGT3' },
  { id: 'silverstone-4h', wcDate: '2026-09-15', track: '4 Hours of Silverstone', classes: 'ELMS LMP2, LMP3, LMGT3' },
  { id: 'fuji', wcDate: '2026-09-29', track: '6 Hours of Fuji', classes: 'Hypercar, LMGT3' },
  { id: 'portimao', wcDate: '2026-10-13', track: '4 Hours of Portimão', classes: 'ELMS LMP2, LMP3, LMGT3' },
  { id: 'lemans', wcDate: '2026-10-20', track: '24 Hours of Le Mans', classes: 'Hypercar, WEC LMP2, LMGT3' },
  { id: 'bahrain', wcDate: '2026-11-10', track: '8 Hours of Bahrain', classes: 'Hypercar, LMGT3' },
  { id: 'monza', wcDate: '2026-11-17', track: '6 Hours of Monza', classes: 'Hypercar, LMGT3' },
  { id: 'silverstone-6h', wcDate: '2026-12-01', track: '6 Hours of Silverstone', classes: 'Hypercar, LMGT3' },
  { id: 'tba-dec', wcDate: '2026-12-15', track: '6 Hours of Watkins Glen', classes: 'Hypercar, WEC LMP2, LMGT3' },
];

/**
 * Maps each official w/c date to the Saturday & Sunday of that same week
 * and marks past / next / upcoming relative to today.
 */
function buildLmuWeekendCalendar(referenceDate = new Date()) {
  const today = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );

  let foundNext = false;

  return LMU_OFFICIAL_WC_EVENTS_2026.map((ev) => {
    const [y, m, d] = ev.wcDate.split('-').map(Number);
    const wc = new Date(y, m - 1, d);
    const daysUntilSat = (6 - wc.getDay() + 7) % 7;
    const sat = new Date(wc);
    sat.setDate(wc.getDate() + daysUntilSat);
    const sun = new Date(sat);
    sun.setDate(sat.getDate() + 1);

    const satDay = String(sat.getDate()).padStart(2, '0');
    const sunDay = String(sun.getDate()).padStart(2, '0');
    const satMonth = PT_MONTHS[sat.getMonth()];
    const sunMonth = PT_MONTHS[sun.getMonth()];

    const dates =
      sat.getMonth() === sun.getMonth()
        ? `${satDay} & ${sunDay} ${sunMonth}`
        : `${satDay} ${satMonth} & ${sunDay} ${sunMonth}`;

    // Only switch away from the current event on the Monday after Sunday's race
    const mondayAfter = new Date(sun);
    mondayAfter.setDate(sun.getDate() + 1);

    let status = 'upcoming';
    if (today >= mondayAfter) {
      status = 'past';
    } else if (!foundNext) {
      status = 'next';
      foundNext = true;
    }

    return {
      ...ev,
      dates,
      status,
    };
  });
}

const LMU_CAR_CLASSES = [
  { id: 'Hypercar', label: 'Hypercar', badgeClass: 'bg-red-500/20 text-red-400 border-red-500/40' },
  { id: 'LMP2', label: 'LMP2', badgeClass: 'bg-blue-500/20 text-blue-400 border-blue-500/40' },
  { id: 'LMP3', label: 'LMP3', badgeClass: 'bg-purple-500/20 text-purple-400 border-purple-500/40' },
  { id: 'LMGT3', label: 'LMGT3', badgeClass: 'bg-orange-500/20 text-orange-400 border-orange-500/40' },
  { id: 'GTE', label: 'GTE', badgeClass: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40' },
];

const LMU_CARS = [
  // Hypercar
  { id: 'alpine-a424', name: 'Alpine A424', brand: 'alpine', classId: 'Hypercar' },
  { id: 'aston-valkyrie', name: 'Aston Martin Valkyrie AMR-LMH', brand: 'aston', classId: 'Hypercar' },
  { id: 'bmw-m-hybrid-v8', name: 'BMW M Hybrid V8', brand: 'bmw', classId: 'Hypercar' },
  { id: 'cadillac-v-series-r', name: 'Cadillac V-Series.R', brand: 'cadillac', classId: 'Hypercar' },
  { id: 'ferrari-499p', name: 'Ferrari 499P', brand: 'ferrari', classId: 'Hypercar' },
  { id: 'genesis-gmr-001', name: 'Genesis GMR-001', brand: 'genesis', classId: 'Hypercar' },
  { id: 'glickenhaus-007', name: 'Glickenhaus SCG 007', brand: 'glickenhaus', classId: 'Hypercar' },
  { id: 'isotta-tipo6', name: 'Isotta Fraschini Tipo 6 LMH-C', brand: 'isotta', classId: 'Hypercar' },
  { id: 'lamborghini-sc63', name: 'Lamborghini SC63', brand: 'lamborghini', classId: 'Hypercar' },
  { id: 'peugeot-9x8', name: 'Peugeot 9X8', brand: 'peugeot', classId: 'Hypercar' },
  { id: 'porsche-963', name: 'Porsche 963', brand: 'porsche', classId: 'Hypercar' },
  { id: 'toyota-gr010', name: 'Toyota GR010 Hybrid', brand: 'toyota', classId: 'Hypercar' },
  { id: 'vanwall-680', name: 'Vanwall Vandervell 680', brand: 'vanwall', classId: 'Hypercar' },
  // LMP2
  { id: 'oreca-07', name: 'Oreca 07 - Gibson (WEC - Restrito 400kW)', brand: 'oreca', classId: 'LMP2' },
  { id: 'oreca-07-elms', name: 'Oreca 07 - Gibson (ELMS - Sem Restrição)', brand: 'oreca', classId: 'LMP2' },
  // LMP3
  { id: 'adess-ad25', name: 'ADESS AD25 / ADESS-03 Evo', brand: 'adess', classId: 'LMP3' },
  { id: 'duqueine-d09', name: 'Duqueine D09', brand: 'duqueine', classId: 'LMP3' },
  { id: 'ginetta-g61', name: 'Ginetta G61-LT-P3 Evo', brand: 'ginetta', classId: 'LMP3' },
  { id: 'ligier-jsp325', name: 'Ligier JS P325', brand: 'ligier', classId: 'LMP3' },
  // LMGT3
  { id: 'aston-vantage-lmgt3', name: 'Aston Martin Vantage AMR LMGT3', brand: 'aston', classId: 'LMGT3' },
  { id: 'bmw-m4-lmgt3', name: 'BMW M4 LMGT3', brand: 'bmw', classId: 'LMGT3' },
  { id: 'corvette-z06-lmgt3', name: 'Chevrolet Corvette Z06 LMGT3.R', brand: 'corvette', classId: 'LMGT3' },
  { id: 'ferrari-296-lmgt3', name: 'Ferrari 296 LMGT3', brand: 'ferrari', classId: 'LMGT3' },
  { id: 'ford-mustang-lmgt3', name: 'Ford Mustang LMGT3', brand: 'ford', classId: 'LMGT3' },
  { id: 'lamborghini-huracan-lmgt3', name: 'Lamborghini Huracán LMGT3 Evo2', brand: 'lamborghini', classId: 'LMGT3' },
  { id: 'lexus-rcf-lmgt3', name: 'Lexus RC F LMGT3', brand: 'lexus', classId: 'LMGT3' },
  { id: 'mclaren-720s-lmgt3', name: 'McLaren 720S LMGT3 Evo', brand: 'mclaren', classId: 'LMGT3' },
  { id: 'mercedes-amg-lmgt3', name: 'Mercedes-AMG LMGT3', brand: 'mercedes', classId: 'LMGT3' },
  { id: 'porsche-911-lmgt3', name: 'Porsche 911 GT3 R (992) LMGT3', brand: 'porsche', classId: 'LMGT3' },
  // GTE
  { id: 'aston-vantage-gte', name: 'Aston Martin Vantage AMR GTE', brand: 'aston', classId: 'GTE' },
  { id: 'corvette-c8r-gte', name: 'Chevrolet Corvette C8.R', brand: 'corvette', classId: 'GTE' },
  { id: 'ferrari-488-gte', name: 'Ferrari 488 GTE Evo', brand: 'ferrari', classId: 'GTE' },
  { id: 'porsche-911-rsr-gte', name: 'Porsche 911 RSR-19', brand: 'porsche', classId: 'GTE' },
];

function ManufacturerLogo({ brand, size = 28 }) {
  const s = size;
  switch (brand) {
    case 'ferrari':
      return (
        <svg width={s} height={s} viewBox="0 0 32 32" fill="none" className="shrink-0 bg-transparent">
          <path
            d="M7 5.5h18v10.5c0 6.8-9 11.5-9 11.5s-9-4.7-9-11.5V5.5z"
            fill="#facc15"
            stroke="#dc2626"
            strokeWidth="1.3"
          />
          <path d="M7.6 5.5h5.6v2.6H7.6z" fill="#16a34a" />
          <path d="M13.2 5.5h5.6v2.6h-5.6z" fill="#f8fafc" />
          <path d="M18.8 5.5h5.6v2.6h-5.6z" fill="#dc2626" />
          {/* Prancing Horse silhouette */}
          <path
            d="M17.8 10.2c.8-.5 1.7-.4 2.1.2-.8.6-1.1 1.4-.9 2.3l1.3 1.4-1.3.7-1.1-1-1.3 2 1.7 3.8-1.4.4-1.5-2.8-1.8 2.4-1.3-.6 1.7-2.8-2.2-1.8.8-1.1 1.8 1.2c.6-1.4 1.3-2.9 2.4-4.1z"
            fill="#0f172a"
          />
        </svg>
      );
    case 'porsche':
      return (
        <svg width={s} height={s} viewBox="0 0 32 32" fill="none" className="shrink-0 bg-transparent">
          <path
            d="M6.5 4.5h19v11.5c0 6.5-9.5 11.5-9.5 11.5S6.5 22.5 6.5 16V4.5z"
            fill="#d97706"
            stroke="#fde047"
            strokeWidth="1.2"
          />
          <rect x="7.8" y="8" width="8.2" height="5.5" fill="#dc2626" />
          <rect x="16" y="8" width="8.2" height="5.5" fill="#111827" />
          <rect x="7.8" y="13.5" width="8.2" height="5.5" fill="#111827" />
          <rect x="16" y="13.5" width="8.2" height="5.5" fill="#dc2626" />
          <path d="M12.5 10.5h7v7c0 2.5-3.5 4.2-3.5 4.2s-3.5-1.7-3.5-4.2v-7z" fill="#facc15" stroke="#111827" strokeWidth="0.9" />
          <circle cx="16" cy="14.2" r="1.4" fill="#111827" />
        </svg>
      );
    case 'bmw':
      return (
        <svg width={s} height={s} viewBox="0 0 32 32" fill="none" className="shrink-0 bg-transparent">
          <circle cx="16" cy="16" r="12.5" stroke="#cbd5e1" strokeWidth="1.6" />
          <circle cx="16" cy="16" r="10.2" fill="#0f172a" stroke="#64748b" strokeWidth="0.8" />
          <path d="M16 7.5a8.5 8.5 0 0 1 8.5 8.5H16V7.5z" fill="#38bdf8" />
          <path d="M7.5 16A8.5 8.5 0 0 1 16 7.5V16H7.5z" fill="#f8fafc" />
          <path d="M16 16h8.5a8.5 8.5 0 0 1-8.5 8.5V16z" fill="#f8fafc" />
          <path d="M7.5 16H16v8.5A8.5 8.5 0 0 1 7.5 16z" fill="#38bdf8" />
        </svg>
      );
    case 'toyota':
      return (
        <svg width={s} height={s} viewBox="0 0 32 32" fill="none" className="shrink-0 bg-transparent">
          <ellipse cx="16" cy="14" rx="12" ry="8" stroke="#cbd5e1" strokeWidth="1.7" />
          <ellipse cx="16" cy="14" rx="3.4" ry="7.6" stroke="#e2e8f0" strokeWidth="1.4" />
          <ellipse cx="16" cy="10.2" rx="7.6" ry="2.6" stroke="#ef4444" strokeWidth="1.3" />
          <text x="16" y="28" textAnchor="middle" fontSize="6" fontWeight="900" fill="#ef4444" fontFamily="sans-serif" letterSpacing="0.6">
            TOYOTA
          </text>
        </svg>
      );
    case 'aston':
      return (
        <svg width={s} height={s} viewBox="0 0 32 32" fill="none" className="shrink-0 bg-transparent">
          <path
            d="M2.5 12h27l-3.8 7H6.3l-3.8-7z"
            stroke="#e2e8f0"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <path d="M4.2 14.3h23.6M5.4 16.6h21.2" stroke="#94a3b8" strokeWidth="0.9" />
          <rect x="9.5" y="12.6" width="13" height="4.2" rx="0.8" fill="#059669" stroke="#a7f3d0" strokeWidth="0.8" />
          <text x="16" y="15.8" textAnchor="middle" fontSize="3.4" fontWeight="800" fill="#ffffff" fontFamily="sans-serif">
            ASTON MARTIN
          </text>
        </svg>
      );
    case 'cadillac':
      return (
        <svg width={s} height={s} viewBox="0 0 32 32" fill="none" className="shrink-0 bg-transparent">
          <path
            d="M4.5 9h23l-2.4 10.5L16 24l-9.1-4.5L4.5 9z"
            fill="#0f172a"
            stroke="#e2e8f0"
            strokeWidth="1.4"
          />
          <path d="M7 11h5.5v4H7z" fill="#f8fafc" />
          <path d="M12.5 11H19v4h-6.5z" fill="#dc2626" />
          <path d="M19 11h6v4h-6z" fill="#eab308" />
          <path d="M8 15h6.5v3.8L16 20.5V15H8z" fill="#2563eb" />
          <path d="M16 15v5.5l7.5-2.5V15H16z" fill="#cbd5e1" />
        </svg>
      );
    case 'alpine':
      return (
        <svg width={s} height={s} viewBox="0 0 32 32" fill="none" className="shrink-0 bg-transparent">
          <path
            d="M4.5 22L18 7.5h4.2L19 22h-3.6l1.3-6.5H10l-3.8 6.5H4.5z"
            fill="#38bdf8"
          />
          <path d="M4.5 18.2h21.5l-1.5 2.4H3l1.5-2.4z" fill="#0284c7" />
        </svg>
      );
    case 'peugeot':
      return (
        <svg width={s} height={s} viewBox="0 0 32 32" fill="none" className="shrink-0 bg-transparent">
          <path
            d="M6.5 4.5h19v11.5c0 6.5-9.5 11-9.5 11s-9.5-4.5-9.5-11V4.5z"
            fill="#0f172a"
            stroke="#e2e8f0"
            strokeWidth="1.3"
          />
          <path
            d="M11 10.5l4-2.5 5 1.5-1.5 3 2.5 2-3.5 1.5-1 3.5-3-1.5-2.5-3.5z"
            stroke="#f8fafc"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <text x="16" y="8" textAnchor="middle" fontSize="3.4" fontWeight="800" fill="#cbd5e1" fontFamily="sans-serif">
            PEUGEOT
          </text>
        </svg>
      );
    case 'lamborghini':
      return (
        <svg width={s} height={s} viewBox="0 0 32 32" fill="none" className="shrink-0 bg-transparent">
          <path
            d="M6.5 5h19v11.5c0 6-9.5 10.5-9.5 10.5S6.5 22.5 6.5 16.5V5z"
            fill="#090d16"
            stroke="#eab308"
            strokeWidth="1.5"
          />
          <path
            d="M11 18.5c1.5-3.5 4-5.5 7.5-5.5l2 2.2-2.2 1.2 1.7 3.1-2.2.8-1.4-2.5-2.8 1.9L11 18.5z"
            fill="#facc15"
          />
        </svg>
      );
    case 'mclaren':
      return (
        <svg width={s} height={s} viewBox="0 0 32 32" fill="none" className="shrink-0 bg-transparent">
          <path
            d="M4 21.5c5.8-8.2 15.8-12.5 24-9-5.8 2.2-10.5 5.4-13.6 10.4-2.6-1-5.8-1.4-10.4-1.4z"
            fill="#f97316"
          />
          <text x="15" y="27.5" textAnchor="middle" fontSize="5.2" fontWeight="900" fill="#e2e8f0" fontFamily="sans-serif" fontStyle="italic">
            McLaren
          </text>
        </svg>
      );
    case 'mercedes':
      return (
        <svg width={s} height={s} viewBox="0 0 32 32" fill="none" className="shrink-0 bg-transparent">
          <circle cx="16" cy="16" r="12" stroke="#cbd5e1" strokeWidth="1.6" />
          <path d="M16 4.5v11.5m0 0l-9.5 6.2m9.5-6.2l9.5 6.2" stroke="#e2e8f0" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'ford':
      return (
        <svg width={s} height={s} viewBox="0 0 32 32" fill="none" className="shrink-0 bg-transparent">
          <ellipse cx="16" cy="16" rx="13.5" ry="7.8" fill="#1d4ed8" stroke="#e2e8f0" strokeWidth="1.4" />
          <ellipse cx="16" cy="16" rx="11.8" ry="6.2" stroke="#93c5fd" strokeWidth="0.7" />
          <text x="16" y="18.8" textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#ffffff" fontFamily="serif" fontStyle="italic">
            Ford
          </text>
        </svg>
      );
    case 'corvette':
      return (
        <svg width={s} height={s} viewBox="0 0 32 32" fill="none" className="shrink-0 bg-transparent">
          {/* Left checkered flag wing */}
          <path d="M3.5 9.5L15.5 16l-2.8 6.5L5.8 18z" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="1" />
          <path d="M5.5 11.5l3 1.8-.8 2.3-3-1.8zM9.2 14.5l3 1.7-.7 2.2-3-1.7z" fill="#0f172a" />
          {/* Right red Corvette wing */}
          <path d="M28.5 9.5L16.5 16l2.8 6.5 6.9-4.5z" fill="#ef4444" stroke="#cbd5e1" strokeWidth="1" />
          <path d="M21 15.5l4-2.2-.7 2.4-4 2.1z" fill="#facc15" />
        </svg>
      );
    case 'lexus':
      return (
        <svg width={s} height={s} viewBox="0 0 32 32" fill="none" className="shrink-0 bg-transparent">
          <ellipse cx="16" cy="15.5" rx="12" ry="8.8" stroke="#cbd5e1" strokeWidth="1.6" />
          <path d="M14.2 8.2L10.5 19.5h10.5" stroke="#f8fafc" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'isotta':
      return (
        <svg width={s} height={s} viewBox="0 0 32 32" fill="none" className="shrink-0 bg-transparent">
          <circle cx="16" cy="16" r="12" stroke="#60a5fa" strokeWidth="1.4" />
          <circle cx="16" cy="16" r="9.4" stroke="#93c5fd" strokeWidth="0.9" strokeDasharray="2 1.2" />
          <text x="16" y="19.8" textAnchor="middle" fontSize="10.5" fontWeight="900" fill="#f8fafc" fontFamily="serif">
            IF
          </text>
        </svg>
      );
    case 'oreca':
      return (
        <svg width={s} height={s} viewBox="0 0 32 32" fill="none" className="shrink-0 bg-transparent">
          <path d="M4 11h24l-2 10H2l2-10z" stroke="#38bdf8" strokeWidth="1.3" />
          <text x="15" y="18.2" textAnchor="middle" fontSize="6.6" fontWeight="900" fill="#f8fafc" fontFamily="sans-serif" fontStyle="italic">
            ORECA
          </text>
        </svg>
      );
    default: {
      const tagMap = {
        ligier: { txt: 'LG', stroke: '#3b82f6', fg: '#93c5fd' },
        duqueine: { txt: 'DQ', stroke: '#a855f7', fg: '#e9d5ff' },
        ginetta: { txt: 'GN', stroke: '#f97316', fg: '#fed7aa' },
        adess: { txt: 'AD', stroke: '#6366f1', fg: '#c7d2fe' },
        genesis: { txt: 'GN', stroke: '#eab308', fg: '#fef08a' },
        glickenhaus: { txt: 'SCG', stroke: '#ef4444', fg: '#fecaca' },
        vanwall: { txt: 'VW', stroke: '#22c55e', fg: '#bbf7d0' },
      };
      const cfg = tagMap[brand] || { txt: 'LMU', stroke: '#64748b', fg: '#f8fafc' };
      return (
        <svg width={s} height={s} viewBox="0 0 32 32" fill="none" className="shrink-0 bg-transparent">
          <rect x="3.5" y="6" width="25" height="20" rx="5" stroke={cfg.stroke} strokeWidth="1.5" />
          <text x="16" y="19.5" textAnchor="middle" fontSize="9.5" fontWeight="900" fill={cfg.fg} fontFamily="sans-serif">
            {cfg.txt}
          </text>
        </svg>
      );
    }
  }
}

const LMU_CIRCUITS = [
  {
    id: 'imola',
    name: 'Autodromo Internazionale Enzo e Dino Ferrari (Imola)',
    shortName: 'Imola',
    country: 'Itália',
    flag: '🇮🇹',
    svgPath: 'M14 50 C20 46, 28 42, 36 39 C43 36, 50 37, 62 36 C71 36, 75 33, 77 26 C78 21, 80 18, 88 18 C96 18, 103 16, 106 18 C108 20, 102 25, 98 31 C94 38, 90 48, 76 50 C62 51, 48 49, 36 51 C26 53, 18 55, 14 52 C12 51, 12 51, 14 50 Z',
  },
  {
    id: 'portimao',
    name: 'Autódromo Internacional do Algarve (Portimão)',
    shortName: 'Portimão',
    country: 'Portugal',
    flag: '🇵🇹',
    svgPath: 'M16 54 L98 54 C108 54, 110 44, 102 34 C96 26, 91 20, 86 21 C82 22, 83 30, 89 35 C94 39, 92 42, 84 42 C78 42, 74 34, 73 25 C72 17, 67 16, 63 22 C59 28, 53 29, 44 26 C35 23, 29 24, 30 29 C31 33, 44 35, 53 38 C59 40, 56 42, 46 42 L29 41 C25 41, 24 36, 23 31 C22 26, 17 28, 15 37 C13 45, 13 54, 16 54 Z',
  },
  {
    id: 'interlagos',
    name: 'Autódromo José Carlos Pace (Interlagos)',
    shortName: 'Interlagos',
    country: 'Brasil',
    flag: '🇧🇷',
    svgPath: 'M14 34 C14 25, 27 18, 46 16 C64 14, 78 14, 88 16 C99 18, 106 25, 106 33 C106 39, 98 38, 92 31 C87 25, 83 20, 79 22 C75 24, 75 30, 71 32 C66 34, 62 25, 54 27 C46 29, 46 37, 56 41 C66 44, 76 46, 83 48 C89 50, 87 56, 75 56 C58 56, 40 54, 28 52 C18 50, 14 42, 14 34 Z',
  },
  {
    id: 'monza',
    name: 'Autodromo Nazionale Monza',
    shortName: 'Monza',
    country: 'Itália',
    flag: '🇮🇹',
    svgPath: 'M20 15 C25 14, 29 17, 34 25 C40 34, 46 41, 56 42 L100 43 C108 43, 108 53, 100 53 L48 53 C36 53, 28 48, 24 38 C20 30, 18 24, 16 19 C15 16, 17 15, 20 15 Z',
  },
  {
    id: 'bahrain',
    name: 'Bahrain International Circuit',
    shortName: 'Bahrain',
    country: 'Bahrein',
    flag: '🇧🇭',
    svgPath: 'M20 55 C18 55, 18 46, 19 36 C20 26, 22 18, 25 14 C27 12, 31 14, 36 20 C42 26, 48 31, 49 34 C50 37, 41 37, 36 38 C32 39, 32 42, 38 42 L62 43 C68 43, 68 38, 64 33 C60 28, 66 16, 73 16 C79 16, 86 27, 94 40 C100 49, 105 55, 98 56 L22 56 Z',
  },
  {
    id: 'barcelona',
    name: 'Circuit de Barcelona-Catalunya',
    shortName: 'Barcelona',
    country: 'Espanha',
    flag: '🇪🇸',
    svgPath: 'M20 53 L100 53 C106 53, 108 46, 105 42 C102 38, 95 40, 94 36 C93 32, 101 32, 103 28 C105 24, 101 20, 94 22 C87 24, 81 26, 75 23 C69 20, 64 19, 59 24 C54 29, 50 34, 42 34 L31 34 C27 34, 27 29, 32 29 L44 29 C50 29, 50 22, 43 22 L21 22 C13 22, 12 36, 20 40 C26 43, 27 46, 24 49 C20 51, 17 53, 20 53 Z',
  },
  {
    id: 'lemans',
    name: 'Circuit de la Sarthe (Le Mans)',
    shortName: 'Le Mans',
    country: 'França',
    flag: '🇫🇷',
    svgPath: 'M14 31 C16 27, 28 24, 44 21 C62 18, 78 15, 94 14 C103 14, 108 15, 106 20 C103 27, 96 39, 90 44 C86 47, 81 49, 76 51 C70 53, 64 52, 59 49 C55 47, 52 52, 45 53 C36 53, 26 53, 21 50 C16 47, 12 36, 14 31 Z',
  },
  {
    id: 'spa',
    name: 'Circuit de Spa-Francorchamps',
    shortName: 'Spa',
    country: 'Bélgica',
    flag: '🇧🇪',
    svgPath: 'M14 52 C18 45, 23 36, 30 30 C38 24, 52 19, 68 16 C78 14, 84 15, 89 18 C93 20, 96 16, 101 20 C106 24, 105 30, 98 31 C91 31, 84 26, 78 28 C72 30, 72 36, 78 40 C86 44, 96 48, 100 52 C102 55, 96 58, 90 55 C82 51, 74 42, 66 38 C59 34, 51 36, 42 42 C32 48, 22 54, 16 55 C12 56, 12 54, 14 52 Z',
  },
  {
    id: 'cota',
    name: 'Circuit of the Americas (COTA)',
    shortName: 'COTA',
    country: 'EUA',
    flag: '🇺🇸',
    svgPath: 'M36 55 C30 50, 20 41, 14 35 C11 32, 16 28, 21 28 C26 28, 30 37, 34 38 C38 39, 41 33, 38 28 C35 24, 39 21, 43 24 C47 28, 48 33, 52 31 C56 29, 58 24, 66 23 C80 21, 96 17, 104 15 C109 14, 108 20, 102 24 C95 28, 84 27, 74 30 C64 33, 54 40, 46 45 C40 49, 39 57, 36 55 Z',
  },
  {
    id: 'paul-ricard',
    name: 'Circuit Paul Ricard',
    shortName: 'Paul Ricard',
    country: 'França',
    flag: '🇫🇷',
    svgPath: 'M14 19 C11 15, 16 13, 22 16 C36 22, 52 27, 68 31 C82 34, 94 36, 101 39 C108 42, 107 49, 101 52 C95 55, 88 53, 88 47 C88 43, 84 42, 76 43 C66 44, 58 41, 46 34 C34 28, 20 23, 14 19 Z',
  },
  {
    id: 'daytona',
    name: 'Daytona International Speedway',
    shortName: 'Daytona',
    country: 'Daytona, Flórida, EUA',
    flag: '🇺🇸',
    svgPath: 'M16 44 C10 32, 16 18, 30 16 L84 12 C104 12, 110 26, 106 40 C102 52, 92 56, 76 56 L28 56 C20 56, 16 50, 16 44 Z M30 16 C28 24, 27 32, 29 36 C31 39, 37 39, 46 39 L61 39 C68 39, 70 33, 68 25 C66 18, 76 16, 86 18 C94 20, 96 28, 92 40 C90 45, 86 47, 81 47 C75 48, 74 52, 76 56',
  },
  {
    id: 'fuji',
    name: 'Fuji Speedway',
    shortName: 'Fuji',
    country: 'Japão',
    flag: '🇯🇵',
    svgPath: 'M16 39 C14 37, 22 27, 31 19 C35 15, 41 16, 48 20 C56 24, 61 28, 63 36 C65 42, 71 45, 75 40 C80 34, 83 24, 88 22 C93 20, 99 23, 102 30 C106 38, 108 43, 101 45 C88 49, 74 53, 64 54 C52 54, 26 44, 16 39 Z',
  },
  {
    id: 'indianapolis',
    name: 'Indianapolis Motor Speedway (Road Course)',
    shortName: 'Indianapolis',
    country: 'Speedway, Indiana, EUA',
    flag: '🇺🇸',
    svgPath: 'M16 54 L94 54 C104 54, 108 46, 108 34 C108 20, 98 13, 86 14 C75 15, 72 22, 72 31 C72 36, 68 37, 60 37 L49 37 C44 37, 42 43, 36 43 C30 43, 27 40, 22 44 C17 48, 13 54, 16 54 Z M93 54 C93 48, 91 46, 86 46 C82 46, 81 42, 82 38 C83 35, 92 35, 96 33 C100 31, 100 22, 90 21 C82 20, 79 25, 78 29',
  },
  {
    id: 'lusail',
    name: 'Lusail International Circuit (Qatar)',
    shortName: 'Qatar',
    country: 'Catar',
    flag: '🇶🇦',
    svgPath: 'M22 55 L96 55 C101 55, 100 50, 94 44 C88 38, 86 33, 88 27 C91 21, 91 18, 83 18 C75 18, 67 28, 63 34 C60 38, 58 34, 59 26 C60 19, 51 14, 46 15 C42 16, 42 26, 38 31 C35 35, 32 30, 29 23 C26 18, 20 19, 21 25 C22 31, 27 35, 25 39 C23 42, 19 44, 19 49 C19 53, 20 55, 22 55 Z',
  },
  {
    id: 'road-atlanta',
    name: 'Michelin Raceway Road Atlanta',
    shortName: 'Road Atlanta',
    country: 'Braselton, Georgia, EUA',
    flag: '🇺🇸',
    svgPath: 'M15 53 C14 51, 20 45, 26 41 C31 38, 35 40, 39 43 C43 45, 48 40, 53 35 C57 31, 56 28, 52 23 C47 18, 49 15, 57 15 C70 14, 84 13, 95 14 C103 14, 107 19, 102 25 C94 33, 84 42, 76 47 C66 52, 54 55, 44 55 C34 55, 28 53, 22 54 C18 55, 16 55, 15 53 Z',
  },
  {
    id: 'sebring',
    name: 'Sebring International Raceway',
    shortName: 'Sebring',
    country: 'EUA',
    flag: '🇺🇸',
    svgPath: 'M18 54 C15 53, 24 42, 34 31 C42 22, 48 15, 55 15 C61 15, 64 19, 64 26 C64 34, 72 38, 83 39 C92 40, 94 49, 85 50 C74 50, 58 50, 48 49 C43 48, 41 42, 43 37 C45 32, 52 29, 52 26 C52 24, 46 26, 40 33 C33 41, 30 46, 32 50 C34 53, 22 55, 18 54 Z',
  },
  {
    id: 'silverstone',
    name: 'Silverstone Circuit',
    shortName: 'Silverstone',
    country: 'Reino Unido',
    flag: '🇬🇧',
    svgPath: 'M17 41 C15 39, 23 28, 30 21 C34 17, 39 19, 46 23 C54 27, 58 32, 62 39 C65 44, 74 44, 75 37 C76 31, 75 24, 81 19 C86 15, 92 19, 97 27 C102 35, 107 41, 101 45 C94 49, 84 54, 77 54 C71 54, 69 47, 64 48 C60 49, 59 54, 52 53 C40 50, 22 45, 17 41 Z',
  },
  {
    id: 'long-beach',
    name: 'Long Beach Grand Prix Circuit',
    shortName: 'Long Beach',
    country: 'Long Beach, Califórnia, EUA',
    flag: '🇺🇸',
    svgPath: 'M20 38 C16 32, 24 18, 34 15 C42 13, 52 18, 66 25 L96 36 C104 34, 108 38, 104 44 C108 48, 104 54, 96 52 L58 37 C52 35, 48 42, 44 50 C40 56, 30 50, 20 38 Z',
  },
  {
    id: 'watkins-glen',
    name: 'Watkins Glen International',
    shortName: 'Watkins Glen',
    country: 'Watkins Glen, Nova York, EUA',
    flag: '🇺🇸',
    svgPath: 'M16 43 C14 41, 24 38, 32 34 C38 31, 40 24, 42 18 C44 14, 49 14, 56 15 C70 17, 86 20, 96 22 C101 23, 103 28, 106 39 C107 44, 104 46, 97 47 C91 48, 88 47, 86 41 C84 34, 82 31, 75 32 C68 33, 62 35, 60 42 C58 48, 55 51, 48 53 C41 56, 36 57, 30 53 C24 49, 18 45, 16 43 Z',
  },
  {
    id: 'laguna-seca',
    name: 'WeatherTech Raceway Laguna Seca',
    shortName: 'Laguna Seca',
    country: 'Monterey, Califórnia, EUA',
    flag: '🇺🇸',
    svgPath: 'M22 51 C20 49, 28 43, 33 38 C36 35, 29 32, 23 28 C19 25, 22 20, 29 18 C44 15, 60 13, 72 12 C78 11, 82 14, 87 21 C91 27, 96 32, 93 35 C90 38, 76 39, 67 41 C61 42, 60 48, 63 52 C66 55, 74 52, 79 49 C83 47, 86 52, 81 55 C74 58, 62 59, 48 56 C36 54, 24 53, 22 51 Z',
  },
];

function CircuitTrackSvg({ svgPath, className = 'h-12 w-20', spin3d = false }) {
  return (
    <svg
      viewBox="0 0 120 70"
      className={`${className} ${spin3d ? 'circuit-orbit-3d' : ''} bg-transparent drop-shadow-[0_0_5px_rgba(56,189,248,0.3)]`}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={svgPath} stroke="#0f172a" strokeWidth="6.5" opacity="0.85" />
      <path d={svgPath} stroke="#334155" strokeWidth="4.4" opacity="0.7" />
      <path d={svgPath} stroke="currentColor" strokeWidth="2.4" />
    </svg>
  );
}

const DRIVER_PORTRAIT_PRESETS = {
  'Bruno Aguiar': {
    suit: '#1e3a8a',
    suitDark: '#172554',
    stripe: '#f97316',
    hair: '#1c1917',
    hairHi: '#44403c',
    skin: '#f1c27d',
    skinDark: '#c68642',
    shades: true,
    helmet: false,
    bgTop: '#1e293b',
    bgBot: '#0f172a',
  },
  'Erich Terezzino': {
    suit: '#18181b',
    suitDark: '#09090b',
    stripe: '#f97316',
    hair: '#3b2f2f',
    hairHi: '#78716c',
    skin: '#ffdbac',
    skinDark: '#d9a066',
    shades: false,
    bald: true,
    helmet: false,
    bgTop: '#172554',
    bgBot: '#0f172a',
  },
  'Iuri Soares': {
    suit: '#f1f5f9',
    suitDark: '#cbd5e1',
    stripe: '#334155',
    hair: '#0f172a',
    hairHi: '#334155',
    skin: '#e0ac69',
    skinDark: '#b37b3b',
    shades: true,
    helmet: false,
    bgTop: '#14532d',
    bgBot: '#052e16',
  },
  'Leandro Agiani': {
    suit: '#18181b',
    suitDark: '#09090b',
    stripe: '#f97316',
    hair: '#292524',
    hairHi: '#57534e',
    skin: '#f1c27d',
    skinDark: '#c68642',
    shades: false,
    prescription: true,
    helmet: false,
    bgTop: '#1e3a8a',
    bgBot: '#0f172a',
  },
  'Marcelo Da Silva': {
    suit: '#0f766e',
    suitDark: '#115e59',
    stripe: '#eab308',
    hair: '#1c1917',
    hairHi: '#44403c',
    skin: '#e0ac69',
    skinDark: '#b37b3b',
    shades: false,
    helmet: false,
    bgTop: '#134e4a',
    bgBot: '#0f172a',
  },
  'Mauricio Chara': {
    suit: '#1e3a8a',
    suitDark: '#172554',
    stripe: '#f97316',
    hair: '#0f172a',
    hairHi: '#334155',
    skin: '#ffdbac',
    skinDark: '#e2b482',
    shades: false,
    eastAsianEyes: true,
    helmet: false,
    bgTop: '#172554',
    bgBot: '#0f172a',
  },
  'Paulo Alonso': {
    suit: '#18181b',
    suitDark: '#09090b',
    stripe: '#84cc16',
    hair: '#94a3b8',
    hairHi: '#e2e8f0',
    skin: '#f1c27d',
    skinDark: '#c68642',
    shades: true,
    helmet: false,
    bgTop: '#14532d',
    bgBot: '#0f172a',
  },
  'Rafael Barison': {
    suit: '#18181b',
    suitDark: '#09090b',
    stripe: '#f97316',
    hair: '#1c1917',
    hairHi: '#57534e',
    skin: '#ffdbac',
    skinDark: '#d9a066',
    shades: false,
    helmet: false,
    bgTop: '#0c4a6e',
    bgBot: '#0f172a',
  },
  'Vitor Justen': {
    suit: '#0f766e',
    suitDark: '#115e59',
    stripe: '#facc15',
    hair: '#78350f',
    hairHi: '#b45309',
    skin: '#f1c27d',
    skinDark: '#c68642',
    shades: false,
    helmet: false,
    bgTop: '#134e4a',
    bgBot: '#0f172a',
  },
  'Convidado 01': {
    suit: '#475569',
    suitDark: '#334155',
    stripe: '#eab308',
    hair: '#0f172a',
    hairHi: '#475569',
    skin: '#e0ac69',
    skinDark: '#b37b3b',
    shades: true,
    helmet: false,
    bgTop: '#1e293b',
    bgBot: '#0f172a',
  },
  'Convidado 02': {
    suit: '#334155',
    suitDark: '#1e293b',
    stripe: '#22c55e',
    hair: '#3f3f46',
    hairHi: '#71717a',
    skin: '#ffdbac',
    skinDark: '#d9a066',
    shades: true,
    helmet: false,
    bgTop: '#1e293b',
    bgBot: '#0f172a',
  },
};

const DRIVER_PHOTO_MAP = {
  'Bruno Aguiar': '/drivers/bruno-aguiar.jpg',
  'Erich Terezzino': '/drivers/erich-terezzino.jpg',
  'Iuri Soares': '/drivers/iuri-soares.jpg',
  'Leandro Agiani': '/drivers/leandro-agiani.jpg',
  'Marcelo Da Silva': '/drivers/marcelo-da-silva.jpg',
  'Mauricio Chara': '/drivers/mauricio-chara.jpg',
  'Paulo Alonso': '/drivers/paulo-afonso.jpg',
  'Rafael Barison': '/drivers/rafael-barison.jpg',
  'Vitor Justen': '/drivers/vitor-justen.jpg',
};

const DRIVER_STATE_MAP = {
  'Leandro Agiani': { code: 'SP', name: 'São Paulo' },
  'Bruno Aguiar': { code: 'SP', name: 'São Paulo' },
  'Erich Terezzino': { code: 'SP', name: 'São Paulo' },
  'Paulo Alonso': { code: 'SP', name: 'São Paulo' },
  'Rafael Barison': { code: 'MS', name: 'Mato Grosso do Sul' },
  'Iuri Soares': { code: 'RJ', name: 'Rio de Janeiro' },
  'Vitor Justen': { code: 'RJ', name: 'Rio de Janeiro' },
  'Marcelo Da Silva': { code: 'SC', name: 'Santa Catarina' },
  'Mauricio Chara': { code: 'PR', name: 'Paraná' },
};

const DRIVER_TLA_MAP = {
  'Leandro Agiani': 'AGI',
  'Marcelo Da Silva': 'MAR',
  'Erich Terezzino': 'ERI',
  'Vitor Justen': 'JUS',
  'Iuri Soares': 'SOA',
  'Rafael Barison': 'BAR',
  'Bruno Aguiar': 'BRU',
  'Paulo Alonso': 'ALO',
  'Mauricio Chara': 'CHA',
};

function getDriverTla(driver) {
  if (!driver || driver === 'ND') return '';
  if (DRIVER_TLA_MAP[driver]) return DRIVER_TLA_MAP[driver];
  const clean = String(driver).trim().replace(/[^A-Za-zÀ-ÿ\s]/g, '');
  const parts = clean.split(/\s+/).filter(Boolean);
  const src = parts.length > 1 ? parts[parts.length - 1] : parts[0] || '';
  return src.slice(0, 3).toUpperCase();
}

function BrazilStateFlagSvg({ stateCode, width = 34, height = 24 }) {
  if (stateCode === 'SP') {
    return (
      <svg width={width} height={height} viewBox="0 0 36 24" className="rounded-[3px] border border-white/20 shadow-sm shrink-0">
        {Array.from({ length: 13 }).map((_, i) => (
          <rect
            key={i}
            x="0"
            y={(i * 24) / 13}
            width="36"
            height={24 / 13 + 0.2}
            fill={i % 2 === 0 ? '#111827' : '#f8fafc'}
          />
        ))}
        <rect x="0" y="0" width="15" height="11.2" fill="#dc2626" />
        <circle cx="7.5" cy="5.6" r="3.4" fill="#f8fafc" />
        <circle cx="7.5" cy="5.6" r="2.1" fill="#16a34a" />
      </svg>
    );
  }
  if (stateCode === 'MS') {
    return (
      <svg width={width} height={height} viewBox="0 0 36 24" className="rounded-[3px] border border-white/20 shadow-sm shrink-0">
        <rect width="36" height="24" fill="#16a34a" />
        <polygon points="0,0 24,0 0,18" fill="#38bdf8" />
        <polygon points="22,0 30,0 0,22 0,16" fill="#f8fafc" />
        <polygon points="6,3.5 6.8,5.8 9.2,5.8 7.3,7.2 8,9.5 6,8.1 4,9.5 4.7,7.2 2.8,5.8 5.2,5.8" fill="#facc15" />
      </svg>
    );
  }
  if (stateCode === 'RJ') {
    return (
      <svg width={width} height={height} viewBox="0 0 36 24" className="rounded-[3px] border border-white/20 shadow-sm shrink-0">
        <rect x="0" y="0" width="18" height="12" fill="#f8fafc" />
        <rect x="18" y="0" width="18" height="12" fill="#60a5fa" />
        <rect x="0" y="12" width="18" height="12" fill="#60a5fa" />
        <rect x="18" y="12" width="18" height="12" fill="#f8fafc" />
        <circle cx="18" cy="12" r="4" fill="#eab308" stroke="#1e293b" strokeWidth="0.6" />
        <circle cx="18" cy="12" r="2.2" fill="#2563eb" />
      </svg>
    );
  }
  if (stateCode === 'SC') {
    return (
      <svg width={width} height={height} viewBox="0 0 36 24" className="rounded-[3px] border border-white/20 shadow-sm shrink-0">
        <rect x="0" y="0" width="36" height="8" fill="#dc2626" />
        <rect x="0" y="8" width="36" height="8" fill="#f8fafc" />
        <rect x="0" y="16" width="36" height="8" fill="#dc2626" />
        <polygon points="18,4.5 27,12 18,19.5 9,12" fill="#16a34a" />
        <circle cx="18" cy="12" r="2.5" fill="#facc15" />
      </svg>
    );
  }
  if (stateCode === 'PR') {
    return (
      <svg width={width} height={height} viewBox="0 0 36 24" className="rounded-[3px] border border-white/20 shadow-sm shrink-0">
        <rect width="36" height="24" fill="#16a34a" />
        <polygon points="0,19 29,0 36,0 36,5 7,24 0,24" fill="#f8fafc" />
        <circle cx="18" cy="12" r="5" fill="#1d4ed8" />
        <path d="M13.5 11.5 Q18 10 22.5 12.5" stroke="#f8fafc" strokeWidth="1.2" fill="none" />
      </svg>
    );
  }
  return null;
}

function DriverAvatar90s({ driver, size = 48 }) {
  if (DRIVER_PHOTO_MAP[driver]) {
    const isSmall = size < 96;
    return (
      <div
        className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden bg-[#0f172a] shadow-md ${isSmall
          ? 'rounded-md border-2 border-[#64748b]'
          : 'rounded-xl border-2 border-amber-500/45 shadow-xl'
          }`}
        style={{ width: size, height: size }}
        title={`Piloto: ${driver}`}
      >
        <img
          src={DRIVER_PHOTO_MAP[driver]}
          alt={driver}
          className={`h-full w-full object-cover ${isSmall ? 'scale-[1.75] origin-[50%_18%]' : 'object-top'
            }`}
          loading="lazy"
        />
      </div>
    );
  }

  if (driver === 'ND') {
    return (
      <div
        className="relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-md border-2 border-[#475569] bg-[#0f172a] shadow-md"
        style={{ width: size, height: size }}
        title="Piloto: ND (Não Definido)"
      >
        <svg width={size} height={size} viewBox="0 0 64 64" className="block">
          <rect width="64" height="64" fill="#0f172a" />
          <path
            d="M10 64 C11 50, 19 43, 32 43 C45 43, 53 50, 54 64 Z"
            fill="#334155"
          />
          <circle cx="32" cy="24" r="12" fill="#334155" />
          <path
            d="M21 22 C21 15, 26 11, 32 11 C38 11, 43 15, 43 22 L41 26 L23 26 Z"
            fill="#1e293b"
          />
        </svg>
      </div>
    );
  }

  const p = DRIVER_PORTRAIT_PRESETS[driver] || DRIVER_PORTRAIT_PRESETS['Convidado 01'];

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-md border-2 border-[#64748b] bg-[#0f172a] shadow-md"
      style={{ width: size, height: size }}
      title={`Piloto: ${driver}`}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        shapeRendering="crispEdges"
        className="block"
      >
        {/* Mega Drive 16-bit Dithered Backdrop */}
        <rect width="64" height="36" fill={p.bgTop} />
        <rect y="36" width="64" height="28" fill={p.bgBot} />
        <rect y="2" width="64" height="1" fill="#ffffff" fillOpacity="0.06" />
        <rect y="10" width="64" height="1" fill="#ffffff" fillOpacity="0.05" />
        <rect y="18" width="64" height="1" fill="#ffffff" fillOpacity="0.04" />
        <rect y="26" width="64" height="1" fill="#ffffff" fillOpacity="0.04" />
        {/* Checkered Pitwall Banner Strip */}
        <rect x="0" y="34" width="8" height="2" fill="#eab308" fillOpacity="0.35" />
        <rect x="16" y="34" width="8" height="2" fill="#eab308" fillOpacity="0.35" />
        <rect x="32" y="34" width="8" height="2" fill="#eab308" fillOpacity="0.35" />
        <rect x="48" y="34" width="8" height="2" fill="#eab308" fillOpacity="0.35" />

        {/* Racing Suit Shoulders & Torso */}
        <path d="M6 64 L8 48 L18 42 L46 42 L56 48 L58 64 Z" fill={p.suit} />
        {/* Shoulder Shading */}
        <path d="M6 64 L8 48 L15 44 L15 64 Z" fill={p.suitDark} />
        <path d="M58 64 L56 48 L49 44 L49 64 Z" fill={p.suitDark} />
        {/* Suit Vertical Stripes */}
        <rect x="17" y="43" width="3" height="21" fill={p.stripe} />
        <rect x="44" y="43" width="3" height="21" fill={p.stripe} />
        {/* Center Zipper Placket */}
        <rect x="30" y="44" width="4" height="20" fill="#0f172a" />
        <rect x="31" y="45" width="2" height="18" fill="#cbd5e1" />
        {/* Velcro Racing Collar */}
        <rect x="22" y="40" width="20" height="6" fill="#f8fafc" />
        <rect x="24" y="41" width="16" height="4" fill={p.suitDark} />
        <rect x="29" y="41" width="6" height="4" fill="#eab308" />
        {/* Chest Sponsor Patches */}
        <rect x="21" y="50" width="7" height="4" fill="#f8fafc" />
        <rect x="22" y="51" width="5" height="2" fill="#dc2626" />
        <rect x="36" y="50" width="7" height="4" fill="#f8fafc" />
        <rect x="37" y="51" width="5" height="2" fill="#0f172a" />

        {/* Neck & Chin Shadow */}
        <rect x="26" y="34" width="12" height="8" fill={p.skinDark} />
        <rect x="28" y="34" width="8" height="7" fill={p.skin} />

        {p.helmet ? (
          <>
            {/* Iconic Senna-inspired Yellow/Green/Blue 16-bit Helmet */}
            <path d="M16 26 C16 12, 22 6, 32 6 C42 6, 48 12, 48 26 L46 37 L18 37 Z" fill="#facc15" />
            {/* Helmet Top Highlight */}
            <path d="M22 10 C27 7, 37 7, 42 10 L40 13 C35 11, 29 11, 24 13 Z" fill="#fef08a" />
            {/* Classic Green & Blue Racing Stripes */}
            <rect x="16" y="21" width="32" height="3" fill="#16a34a" />
            <rect x="16" y="24" width="32" height="2" fill="#1d4ed8" />
            {/* Visor Opening */}
            <rect x="20" y="17" width="24" height="10" rx="2" fill="#0f172a" />
            {/* Visor Glare */}
            <rect x="22" y="19" width="7" height="2" fill="#38bdf8" />
            <rect x="35" y="19" width="5" height="2" fill="#38bdf8" />
            {/* Chin Guard */}
            <rect x="21" y="29" width="22" height="7" fill="#eab308" />
            <rect x="27" y="31" width="10" height="3" fill="#0f172a" />
          </>
        ) : (
          <>
            {/* Ears */}
            <rect x="18" y="22" width="3" height="7" fill={p.skinDark} />
            <rect x="43" y="22" width="3" height="7" fill={p.skinDark} />

            {/* Sculpted Face */}
            <path d="M20 14 L44 14 L44 30 L38 37 L26 37 L20 30 Z" fill={p.skin} />
            {/* Jawline & Cheek Shading */}
            <path d="M20 26 L23 30 L27 35 L37 35 L41 30 L44 26 L44 30 L38 37 L26 37 L20 30 Z" fill={p.skinDark} />

            {p.bald ? (
              <>
                {/* Bald Head Top Dome + Scalp Highlight + Side Hair */}
                <path d="M20 15 C20 8, 25 6, 32 6 C39 6, 44 8, 44 15 Z" fill={p.skin} />
                <rect x="25" y="9" width="10" height="2" fill="#ffffff" fillOpacity="0.35" />
                <rect x="27" y="11" width="6" height="1" fill="#ffffff" fillOpacity="0.22" />
                <rect x="19" y="16" width="2" height="6" fill={p.hair} />
                <rect x="43" y="16" width="2" height="6" fill={p.hair} />
              </>
            ) : (
              <>
                {/* Forehead Highlight */}
                <rect x="25" y="16" width="14" height="3" fill="#ffffff" fillOpacity="0.16" />
                {/* 90s Hair with 16-bit Volume & Highlight */}
                <path d="M18 20 L19 10 L25 6 L40 6 L45 10 L46 20 L43 20 L42 14 L22 14 L21 20 Z" fill={p.hair} />
                <rect x="23" y="8" width="14" height="2" fill={p.hairHi} />
                <rect x="26" y="10" width="8" height="2" fill={p.hairHi} />
              </>
            )}

            {/* Eyebrows */}
            <rect x="23" y="20" width="6" height="1.5" fill={p.hair} />
            <rect x="35" y="20" width="6" height="1.5" fill={p.hair} />

            {/* Eyes, Prescription Glasses, or Racing Shades */}
            {p.shades ? (
              <>
                <rect x="22" y="21" width="8" height="4" fill="#0f172a" />
                <rect x="34" y="21" width="8" height="4" fill="#0f172a" />
                <rect x="30" y="22" width="4" height="1.5" fill="#94a3b8" />
                <rect x="23" y="22" width="3" height="1" fill="#38bdf8" />
                <rect x="35" y="22" width="3" height="1" fill="#38bdf8" />
              </>
            ) : p.eastAsianEyes ? (
              <>
                {/* 16-bit East Asian almond eyes */}
                <rect x="23" y="22.5" width="5" height="1.4" fill="#0f172a" />
                <rect x="36" y="22.5" width="5" height="1.4" fill="#0f172a" />
                <rect x="24" y="22.5" width="1.5" height="1" fill="#f8fafc" fillOpacity="0.65" />
                <rect x="37" y="22.5" width="1.5" height="1" fill="#f8fafc" fillOpacity="0.65" />
              </>
            ) : (
              <>
                {/* Eye whites + Pupils */}
                <rect x="23" y="22" width="5" height="2" fill="#f8fafc" />
                <rect x="36" y="22" width="5" height="2" fill="#f8fafc" />
                <rect x="25" y="22" width="2" height="2" fill="#0f172a" />
                <rect x="38" y="22" width="2" height="2" fill="#0f172a" />
                {p.prescription && (
                  <>
                    {/* Prescription Glasses Frame + Subtle Lens Glint */}
                    <rect x="21" y="20.5" width="9" height="5" fill="#bae6fd" fillOpacity="0.22" stroke="#1e293b" strokeWidth="1.2" />
                    <rect x="34" y="20.5" width="9" height="5" fill="#bae6fd" fillOpacity="0.22" stroke="#1e293b" strokeWidth="1.2" />
                    <rect x="30" y="22" width="4" height="1.2" fill="#1e293b" />
                    <rect x="20" y="22" width="1.5" height="1" fill="#1e293b" />
                    <rect x="42.5" y="22" width="1.5" height="1" fill="#1e293b" />
                  </>
                )}
              </>
            )}

            {/* Nose Bridge & Shadow */}
            <rect x="31" y="22" width="2" height="6" fill={p.skinDark} />
            <rect x="30" y="27" width="4" height="1" fill={p.skinDark} />

            {/* Determined 90s Smirk */}
            <rect x="28" y="31" width="8" height="1.5" fill="#7c2d12" />
            <rect x="29" y="31" width="5" height="1" fill="#f8fafc" fillOpacity="0.6" />
          </>
        )}

        {/* CRT Scanline Gloss */}
        <rect x="0" y="0" width="64" height="64" fill="none" stroke="#0f172a" strokeWidth="2" />
      </svg>
    </div>
  );
}

function detectCircuitIdFromEvent(ev) {
  if (!ev) return 'monza';
  const raw = `${ev.id || ''} ${ev.track || ''}`.toLowerCase();
  const matched = LMU_CIRCUITS.find(
    (c) => raw.includes(c.id) || raw.includes(c.shortName.toLowerCase())
  );
  return matched ? matched.id : 'monza';
}

function MiniPirelliTire({ size = 16 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className="shrink-0 drop-shadow-sm"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10.5" fill="#0b0f17" stroke="#334155" strokeWidth="1" />
      <path
        d="M5.2 6.8 A9 9 0 0 1 18.8 6.8"
        fill="none"
        stroke="#eab308"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path
        d="M18.8 17.2 A9 9 0 0 1 5.2 17.2"
        fill="none"
        stroke="#eab308"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <circle cx="12" cy="12" r="5.2" fill="#1e293b" stroke="#64748b" strokeWidth="1" />
      <circle cx="12" cy="12" r="1.8" fill="#eab308" />
    </svg>
  );
}

const INITIAL_NEXT_EVENT = buildLmuWeekendCalendar().find((e) => e.status === 'next');

const DEFAULT_PARAMS = {
  championship: 'WEC',
  carClass: 'LMGT3',
  carId: 'porsche-911-lmgt3',
  circuitId: detectCircuitIdFromEvent(INITIAL_NEXT_EVENT),
  raceDate: new Date().toISOString().slice(0, 10),
  sessionStart: '14:00',
  raceDurationStr: '06:00',
  lapTimeStr: '01:45.320',
  tankCapacityL: 100,
  fuelPerLapL: 3.1,
  virtualEnergyPerLapPct: 2.1,
  fpDurationMin: 5,
  qualyDurationMin: 15,
  availableTires: 24,
  pitlaneLossSec: 30,
  tireWearPerLapPct: { FL: 1.0, FR: 1.2, RL: 0.8, RR: 0.9 },
};

const DEFAULT_FULL_TIRES = { FL: 100, FR: 100, RL: 100, RR: 100 };

const DEFAULT_PRE_SESSIONS = {
  fp: {
    driver: 'Leandro Agiani',
    tiresStart: { FL: 100, FR: 100, RL: 100, RR: 100 },
    tiresEnd: { FL: 100, FR: 100, RL: 100, RR: 100 },
  },
  qualy: {
    driver: 'Bruno Aguiar',
    tiresStart: { FL: 100, FR: 100, RL: 100, RR: 100 },
    tiresEnd: { FL: 88, FR: 84, RL: 90, RR: 89 },
    tiresEndEnabled: false,
  },
};

const DEFAULT_STINT_OVERRIDES = {
  1: {
    driver: 'Leandro Agiani',
    pitScenario: '4_tires_fuel',
    tiresStart: { FL: 100, FR: 100, RL: 100, RR: 100 },
    tiresEnd: { FL: 68, FR: 62, RL: 74, RR: 72 },
    tiresEndEnabled: false,
  },
  2: {
    driver: 'Bruno Aguiar',
    pitScenario: '2_tires_fuel',
    tiresStart: { FL: 100, FR: 100, RL: 100, RR: 100 },
    tiresEnd: { FL: 71, FR: 66, RL: 77, RR: 75 },
    tiresEndEnabled: false,
  },
  3: {
    driver: 'Erich Terezzino',
    pitScenario: 'fuel_only',
    tiresStart: { FL: 100, FR: 100, RL: 100, RR: 100 },
    tiresEnd: { FL: 54, FR: 48, RL: 61, RR: 58 },
    tiresEndEnabled: false,
  },
  4: {
    driver: 'Iuri Soares',
    pitScenario: '4_tires_fuel',
    tiresStart: { FL: 100, FR: 100, RL: 100, RR: 100 },
    tiresEnd: { FL: 69, FR: 64, RL: 75, RR: 73 },
    tiresEndEnabled: false,
  },
  5: {
    driver: 'Vitor Justen',
    pitScenario: 'driver_swap_only',
    tiresStart: { FL: 'keep', FR: 'keep', RL: 'keep', RR: 'keep' },
    tiresEnd: { FL: 59, FR: 52, RL: 66, RR: 63 },
    tiresEndEnabled: false,
  },
  6: {
    driver: 'Paulo Alonso',
    pitScenario: 'fuel_only',
    tiresStart: { FL: 100, FR: 100, RL: 100, RR: 100 },
    tiresEnd: { FL: 65, FR: 60, RL: 72, RR: 70 },
    tiresEndEnabled: false,
  },
};

const DEFAULT_EVENT_CONFIG = {
  championship: DEFAULT_PARAMS.championship,
  circuitId: DEFAULT_PARAMS.circuitId,
  raceDurationStr: DEFAULT_PARAMS.raceDurationStr,
  fpDurationMin: DEFAULT_PARAMS.fpDurationMin,
  qualyDurationMin: DEFAULT_PARAMS.qualyDurationMin,
};

const DEFAULT_CAR_PARAMS = {
  carClass: DEFAULT_PARAMS.carClass,
  carId: DEFAULT_PARAMS.carId,
  raceDate: DEFAULT_PARAMS.raceDate,
  sessionStart: DEFAULT_PARAMS.sessionStart,
  lapTimeStr: DEFAULT_PARAMS.lapTimeStr,
  tankCapacityL: DEFAULT_PARAMS.tankCapacityL,
  fuelPerLapL: DEFAULT_PARAMS.fuelPerLapL,
  virtualEnergyPerLapPct: DEFAULT_PARAMS.virtualEnergyPerLapPct,
  availableTires: DEFAULT_PARAMS.availableTires,
  pitlaneLossSec: DEFAULT_PARAMS.pitlaneLossSec,
  tireWearPerLapPct: { ...DEFAULT_PARAMS.tireWearPerLapPct },
};

const GLOBAL_PARAM_KEYS = new Set([
  'championship',
  'circuitId',
  'raceDurationStr',
  'fpDurationMin',
  'qualyDurationMin',
]);

const STANDARD_CAR_NAMES = ['ROCKY', 'APOLLO', 'DRAGO', 'LANG'];

const CAR_SLOT_PRESETS = {
  'car-1': {
    id: 'car-1',
    defaultLabel: 'ROCKY',
    color: 'amber',
    dotClass: 'bg-[#eab308]',
    ringClass: 'border-amber-500/70 bg-amber-500/15 text-amber-200',
    badgeClass: 'border-amber-500/50 bg-amber-500/15 text-amber-300',
    accentBorder: 'border-l-amber-400',
    defaultCarClass: 'LMGT3',
    defaultCarId: 'porsche-911-lmgt3',
  },
  'car-2': {
    id: 'car-2',
    defaultLabel: 'APOLLO',
    color: 'sky',
    dotClass: 'bg-sky-400',
    ringClass: 'border-sky-500/70 bg-sky-500/15 text-sky-200',
    badgeClass: 'border-sky-500/50 bg-sky-500/15 text-sky-300',
    accentBorder: 'border-l-sky-400',
    defaultCarClass: 'LMGT3',
    defaultCarId: 'ford-mustang-lmgt3',
  },
  'car-3': {
    id: 'car-3',
    defaultLabel: 'DRAGO',
    color: 'emerald',
    dotClass: 'bg-[#22c55e]',
    ringClass: 'border-emerald-500/70 bg-emerald-500/15 text-emerald-200',
    badgeClass: 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300',
    accentBorder: 'border-l-emerald-400',
    defaultCarClass: 'LMP2',
    defaultCarId: 'oreca-07',
  },
  'car-4': {
    id: 'car-4',
    defaultLabel: 'LANG',
    color: 'purple',
    dotClass: 'bg-purple-400',
    ringClass: 'border-purple-500/70 bg-purple-500/15 text-purple-200',
    badgeClass: 'border-purple-500/50 bg-purple-500/15 text-purple-300',
    accentBorder: 'border-l-purple-400',
    defaultCarClass: 'LMGT3',
    defaultCarId: 'ferrari-296-lmgt3',
  },
};

const ALL_CAR_SLOT_IDS = ['car-1', 'car-2', 'car-3', 'car-4'];

function createDefaultCarState(slotId = 'car-1', usePresetSamples = false) {
  const preset = CAR_SLOT_PRESETS[slotId] || CAR_SLOT_PRESETS['car-1'];
  const clearedPre = {
    fp: {
      driver: 'ND',
      tiresStart: { ...DEFAULT_FULL_TIRES },
      tiresEnd: { ...DEFAULT_FULL_TIRES },
    },
    qualy: {
      driver: 'ND',
      tiresStart: { ...DEFAULT_FULL_TIRES },
      tiresEnd: { ...DEFAULT_FULL_TIRES },
      tiresEndEnabled: false,
    },
  };
  const clearedOverrides = {};
  for (let i = 1; i <= 60; i += 1) {
    clearedOverrides[i] = {
      driver: 'ND',
      pitScenario: '4_tires_fuel',
      tiresStart: { ...DEFAULT_FULL_TIRES },
      tiresEnd: { ...DEFAULT_FULL_TIRES },
      tiresEndEnabled: false,
    };
  }
  return {
    id: slotId,
    label: preset.defaultLabel,
    color: preset.color,
    carParams: {
      ...DEFAULT_CAR_PARAMS,
      carClass: preset.defaultCarClass,
      carId: preset.defaultCarId,
    },
    preSessions: usePresetSamples
      ? JSON.parse(JSON.stringify(DEFAULT_PRE_SESSIONS))
      : clearedPre,
    stintOverrides: usePresetSamples
      ? JSON.parse(JSON.stringify(DEFAULT_STINT_OVERRIDES))
      : clearedOverrides,
    racePreSessions: null,
    raceStintOverrides: null,
    completedItems: {},
    selectedDrivers: [],
  };
}

function normalizeMultiCarPayload(raw) {
  const defaultCar1 = createDefaultCarState('car-1', true);
  if (!raw || typeof raw !== 'object') {
    return {
      version: 2,
      eventConfig: { ...DEFAULT_EVENT_CONFIG },
      carOrder: ['car-1'],
      activeCarId: 'car-1',
      cars: { 'car-1': defaultCar1 },
      eventSignups: {},
    };
  }

  // v2 multi-car format
  if (raw.cars && typeof raw.cars === 'object') {
    const rawOrder = Array.isArray(raw.carOrder)
      ? raw.carOrder.filter((id) => ALL_CAR_SLOT_IDS.includes(id) && raw.cars[id])
      : Object.keys(raw.cars).filter((id) => ALL_CAR_SLOT_IDS.includes(id));
    const carOrder = rawOrder.length > 0 ? rawOrder.slice(0, 3) : ['car-1'];
    const normalizedCars = {};
    carOrder.forEach((id) => {
      const base = createDefaultCarState(id, id === 'car-1');
      const incoming = raw.cars[id] || {};
      normalizedCars[id] = {
        ...base,
        ...incoming,
        id,
        label:
          typeof incoming.label === 'string' && incoming.label.trim()
            ? incoming.label
            : base.label,
        color: incoming.color || base.color,
        carParams: {
          ...base.carParams,
          ...(raw.eventConfig?.raceDate ? { raceDate: raw.eventConfig.raceDate } : {}),
          ...(raw.eventConfig?.sessionStart ? { sessionStart: raw.eventConfig.sessionStart } : {}),
          ...(incoming.carParams || {}),
          tireWearPerLapPct: {
            ...DEFAULT_CAR_PARAMS.tireWearPerLapPct,
            ...(incoming.carParams?.tireWearPerLapPct || {}),
          },
        },
        preSessions: { ...base.preSessions, ...(incoming.preSessions || {}) },
        stintOverrides: incoming.stintOverrides || base.stintOverrides,
        racePreSessions:
          incoming.racePreSessions !== undefined ? incoming.racePreSessions : null,
        raceStintOverrides:
          incoming.raceStintOverrides !== undefined ? incoming.raceStintOverrides : null,
        completedItems: incoming.completedItems || {},
        selectedDrivers: Array.isArray(incoming.selectedDrivers)
          ? incoming.selectedDrivers.filter((d) => DRIVERS.includes(d) && d !== 'ND').slice(0, 6)
          : [],
      };
    });
    const activeCarId = carOrder.includes(raw.activeCarId) ? raw.activeCarId : carOrder[0];
    return {
      version: 2,
      eventConfig: { ...DEFAULT_EVENT_CONFIG, ...(raw.eventConfig || {}) },
      carOrder,
      activeCarId,
      cars: normalizedCars,
      eventSignups: raw.eventSignups || {},
      raceHistory: raw.raceHistory || { driverTotals: {}, races: [] },
    };
  }

  // Legacy v1 single-car format migration
  const legacyParams = { ...DEFAULT_PARAMS, ...(raw.params || {}) };
  const eventConfig = {
    championship: legacyParams.championship || DEFAULT_EVENT_CONFIG.championship,
    circuitId: legacyParams.circuitId || DEFAULT_EVENT_CONFIG.circuitId,
    raceDurationStr: legacyParams.raceDurationStr || DEFAULT_EVENT_CONFIG.raceDurationStr,
    fpDurationMin:
      legacyParams.fpDurationMin !== undefined
        ? legacyParams.fpDurationMin
        : DEFAULT_EVENT_CONFIG.fpDurationMin,
    qualyDurationMin:
      legacyParams.qualyDurationMin !== undefined
        ? legacyParams.qualyDurationMin
        : DEFAULT_EVENT_CONFIG.qualyDurationMin,
  };
  const car1 = {
    ...defaultCar1,
    carParams: {
      carClass: legacyParams.carClass || DEFAULT_CAR_PARAMS.carClass,
      carId: legacyParams.carId || DEFAULT_CAR_PARAMS.carId,
      raceDate: legacyParams.raceDate || DEFAULT_CAR_PARAMS.raceDate,
      sessionStart: legacyParams.sessionStart || DEFAULT_CAR_PARAMS.sessionStart,
      lapTimeStr: legacyParams.lapTimeStr || DEFAULT_CAR_PARAMS.lapTimeStr,
      tankCapacityL: legacyParams.tankCapacityL || DEFAULT_CAR_PARAMS.tankCapacityL,
      fuelPerLapL: legacyParams.fuelPerLapL || DEFAULT_CAR_PARAMS.fuelPerLapL,
      virtualEnergyPerLapPct:
        legacyParams.virtualEnergyPerLapPct || DEFAULT_CAR_PARAMS.virtualEnergyPerLapPct,
      availableTires:
        legacyParams.availableTires !== undefined
          ? legacyParams.availableTires
          : DEFAULT_CAR_PARAMS.availableTires,
      pitlaneLossSec:
        legacyParams.pitlaneLossSec !== undefined
          ? legacyParams.pitlaneLossSec
          : DEFAULT_CAR_PARAMS.pitlaneLossSec,
    },
    preSessions: { ...DEFAULT_PRE_SESSIONS, ...(raw.preSessions || {}) },
    stintOverrides: raw.stintOverrides || DEFAULT_STINT_OVERRIDES,
    racePreSessions: raw.racePreSessions !== undefined ? raw.racePreSessions : null,
    raceStintOverrides: raw.raceStintOverrides !== undefined ? raw.raceStintOverrides : null,
    completedItems: raw.completedItems || {},
  };

  return {
    version: 2,
    eventConfig,
    carOrder: ['car-1'],
    activeCarId: 'car-1',
    cars: { 'car-1': car1 },
    eventSignups: raw.eventSignups || {},
    raceHistory: raw.raceHistory || { driverTotals: {}, races: [] },
  };
}

/**
 * Normalizes a social network handle or URL into an external https:// URL.
 */
function normalizeSocialUrl(network, raw) {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^(www\.)?(instagram\.com|instagr\.am|youtube\.com|youtu\.be|facebook\.com|fb\.com)/i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  const handle = trimmed.replace(/^@/, '');
  if (network === 'instagram') return `https://instagram.com/${handle}`;
  if (network === 'youtube') return `https://youtube.com/@${handle}`;
  if (network === 'facebook') return `https://facebook.com/${handle}`;
  return `https://${trimmed}`;
}

function SocialBrandIcon({ network, className = 'h-4 w-4' }) {
  if (network === 'instagram') {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="ig-grad" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#f58529" />
            <stop offset="50%" stopColor="#dd2a7b" />
            <stop offset="100%" stopColor="#8134af" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="20" height="20" rx="5.5" fill="url(#ig-grad)" />
        <circle cx="12" cy="12" r="4.2" stroke="#fff" strokeWidth="1.9" />
        <circle cx="17.2" cy="6.8" r="1.15" fill="#fff" />
      </svg>
    );
  }
  if (network === 'youtube') {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
        <rect x="1.5" y="4.5" width="21" height="15" rx="4" fill="#FF0000" />
        <path d="M10 9.2L15.5 12L10 14.8V9.2Z" fill="#FFFFFF" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <rect x="2" y="2" width="20" height="20" rx="5" fill="#1877F2" />
      <path
        d="M15.4 12.8l.4-2.6h-2.5V8.5c0-.7.35-1.4 1.45-1.4h1.13V4.9s-1.02-.17-2-.17c-2.04 0-3.38 1.24-3.38 3.48v1.99H8.2v2.6h2.3V19h2.8v-6.2h2.1z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

function DriverBioBadges({ driver, raceHistory }) {
  const socials = raceHistory?.driverSocials?.[driver] || [];
  const trophies = raceHistory?.driverTrophies?.[driver] || [];
  const uniqueNetworks = Array.from(new Set(socials.map((s) => s.network)));
  const hasTrophies = trophies.length > 0;
  if (uniqueNetworks.length === 0 && !hasTrophies) return null;
  return (
    <span className="inline-flex items-center gap-1.5 ml-2 align-middle">
      {uniqueNetworks.map((net) => (
        <SocialBrandIcon key={net} network={net} className="h-3.5 w-3.5 opacity-90" />
      ))}
      {hasTrophies && (
        <span
          className="inline-flex items-center gap-0.5 text-[10px] font-extrabold text-[#eab308]"
          aria-label={`Possui ${trophies.length} troféu(s) na bio`}
        >
          <Trophy className="h-3.5 w-3.5" />
          <span>{trophies.length}</span>
        </span>
      )}
    </span>
  );
}

/**
 * Returns upcoming birthday info if driver's birthday is within the next 15 days (inclusive).
 */
function getUpcomingBirthdayInfo(birthDateStr) {
  if (!birthDateStr || typeof birthDateStr !== 'string' || !birthDateStr.includes('-')) return null;
  const parts = birthDateStr.split('-');
  if (parts.length !== 3) return null;
  const month = parseInt(parts[1], 10);
  const day = parseInt(parts[2], 10);
  if (!month || !day || month < 1 || month > 12 || day < 1 || day > 31) return null;

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let nextBday = new Date(now.getFullYear(), month - 1, day);
  if (nextBday < today) {
    nextBday = new Date(now.getFullYear() + 1, month - 1, day);
  }
  const diffDays = Math.round((nextBday.getTime() - today.getTime()) / 86400000);
  if (diffDays < 0 || diffDays > 15) return null;
  return {
    diffDays,
    isToday: diffDays === 0,
    dayMonth: `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}`,
  };
}

/**
 * Builds a Steam Community profile URL from a SteamID64, custom vanity ID, or full URL.
 */
function getSteamProfileUrl(steamId) {
  const trimmed = (steamId || '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^\d{15,20}$/.test(trimmed)) return `https://steamcommunity.com/profiles/${trimmed}`;
  return `https://steamcommunity.com/id/${encodeURIComponent(trimmed)}`;
}

/**
 * Calculates driver's current age in years from YYYY-MM-DD birth date.
 */
function getDriverAge(birthDateStr) {
  if (!birthDateStr || typeof birthDateStr !== 'string' || !birthDateStr.includes('-')) return null;
  const parts = birthDateStr.split('-');
  if (parts.length !== 3) return null;
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);
  const day = parseInt(parts[2], 10);
  if (!year || !month || !day || year < 1900) return null;
  const today = new Date();
  let age = today.getFullYear() - year;
  const mDiff = today.getMonth() + 1 - month;
  if (mDiff < 0 || (mDiff === 0 && today.getDate() < day)) {
    age -= 1;
  }
  return age >= 0 ? age : null;
}

/**
 * Compresses an uploaded trophy image into a lightweight JPEG data URL.
 */
function compressTrophyPhoto(file, maxSize = 360, quality = 0.65) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxSize || height > maxSize) {
          if (width >= height) {
            height = Math.round((height * maxSize) / width);
            width = maxSize;
          } else {
            width = Math.round((width * maxSize) / height);
            height = maxSize;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        if (dataUrl.length > 36000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.5);
        }
        if (dataUrl.length > 42000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.38);
        }
        resolve(dataUrl);
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/**
 * Parses lap time string in format MM:SS.mmm, MM:SS, or seconds into total seconds.
 */
function parseLapTimeToSeconds(str) {
  if (!str || typeof str !== 'string') return 105.32;
  const trimmed = str.trim();
  if (trimmed.includes(':')) {
    const parts = trimmed.split(':');
    const mins = parseFloat(parts[0]);
    const secs = parseFloat(parts[1]);
    if (!Number.isNaN(mins) && !Number.isNaN(secs) && mins >= 0 && secs >= 0) {
      const total = mins * 60 + secs;
      return total > 5 ? total : 105.32;
    }
  } else {
    const secs = parseFloat(trimmed);
    if (!Number.isNaN(secs) && secs > 5) return secs;
  }
  return 105.32;
}

/**
 * Parses HH:MM into minutes from midnight.
 */
function parseTimeToMinutes(timeStr) {
  if (!timeStr || !timeStr.includes(':')) return 14 * 60;
  const [h, m] = timeStr.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 14 * 60;
  return h * 60 + m;
}

/**
 * Parses HH:MM duration string (e.g. "06:00", "24:00") into total minutes.
 */
function parseDurationHHMMToMinutes(durationStr) {
  if (!durationStr || typeof durationStr !== 'string') return 360;
  const trimmed = durationStr.trim();
  if (trimmed.includes(':')) {
    const [hStr, mStr] = trimmed.split(':');
    const h = parseInt(hStr, 10);
    const m = parseInt(mStr, 10);
    if (!Number.isNaN(h) && !Number.isNaN(m) && h >= 0 && m >= 0 && m < 60) {
      const total = h * 60 + m;
      return total > 0 ? total : 360;
    }
  } else {
    const mins = parseInt(trimmed, 10);
    if (!Number.isNaN(mins) && mins > 0) return mins;
  }
  return 360;
}

/**
 * Formats total minutes (may be fractional) into HH:MM (24h wrap).
 */
function formatMinutesToHHMM(totalMinutes) {
  const rounded = Math.round(totalMinutes);
  const wrapped = ((rounded % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Returns tire color classes based on remaining rubber percentage.
 * > 75%: emerald, 50% - 75%: amber, < 50%: red
 */
function getTireBadgeClasses(pct) {
  if (pct > 75) {
    return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40 hover:border-emerald-400';
  }
  if (pct >= 50) {
    return 'bg-amber-500/15 text-amber-400 border-amber-500/40 hover:border-amber-400';
  }
  return 'bg-red-500/15 text-red-400 border-red-500/40 hover:border-red-400';
}

function getTireBarColor(pct) {
  if (pct > 75) return 'bg-emerald-500';
  if (pct >= 50) return 'bg-amber-500';
  return 'bg-red-500';
}

function getTireTextColor(pct) {
  if (pct > 75) return 'text-emerald-400';
  if (pct >= 50) return 'text-amber-400';
  return 'text-red-400';
}

function getTireCountForScenario(scenarioId) {
  switch (scenarioId) {
    case '4_tires_fuel':
    case '4_tires_swap_fuel':
      return 4;
    case '2_tires_fuel':
    case '2_tires_swap_fuel':
      return 2;
    case 'swap_fuel':
    case 'fuel_only':
    case 'driver_swap_only':
    default:
      return 0;
  }
}

function calculatePitStopDetails({
  scenarioId,
  params,
  carClass,
  nextStintLaps,
  stintLaps,
  remainingFuelL = 0,
  remainingEnergyPct = 0,
  hasDriverSwap = false,
  fillToMax = false,
}) {
  const isElms = params.championship === 'ELMS';
  const tankL = Math.max(1, Number(params.tankCapacityL) || 100);
  const fuelPerLap = Math.max(0.1, Number(params.fuelPerLapL) || 3.1);
  const energyPerLap = Math.max(0.1, Number(params.virtualEnergyPerLapPct) || 2.1);

  const targetLaps = Math.max(0, Number(nextStintLaps ?? stintLaps) || 0);
  const needsRefuel = scenarioId !== 'driver_swap_only';

  let neededEnergyPct = 0;
  let neededLiters = 0;
  let deltaEnergyPct = 0;
  let deltaLiters = 0;
  let refuelSec = 0;

  if (needsRefuel && (fillToMax || targetLaps > 0)) {
    if (isElms) {
      neededLiters = fillToMax ? tankL : Math.min(tankL, Math.max(0, targetLaps * fuelPerLap));
      deltaLiters = Math.min(tankL, Math.max(0, neededLiters - Math.max(0, remainingFuelL)));
      refuelSec = deltaLiters > 0 ? deltaLiters / 2.5 + 3 : 0;
    } else {
      neededEnergyPct = fillToMax ? 100 : Math.min(100, Math.max(0, targetLaps * energyPerLap));
      neededLiters = Math.max(0, (fillToMax ? Math.floor(100 / energyPerLap) : targetLaps) * fuelPerLap);
      deltaEnergyPct = Math.min(100, Math.max(0, neededEnergyPct - Math.max(0, remainingEnergyPct)));
      deltaLiters = Math.max(0, neededLiters - Math.max(0, remainingFuelL));
      refuelSec = deltaEnergyPct > 0 ? deltaEnergyPct * 0.36 + 3 : 0;
    }
  }

  const tiresCount = getTireCountForScenario(scenarioId);
  const tireSec = tiresCount === 4 ? 13 : tiresCount === 2 ? 7 : 0;

  const scenarioHasSwap =
    scenarioId === 'driver_swap_only' ||
    scenarioId === 'swap_fuel' ||
    scenarioId === '2_tires_swap_fuel' ||
    scenarioId === '4_tires_swap_fuel';
  const swapActive = Boolean(hasDriverSwap) || scenarioHasSwap;
  const baseWithSwapSec = swapActive ? Math.max(refuelSec, 25) : refuelSec;

  const stationarySec = Math.round((baseWithSwapSec + tireSec) * 10) / 10;
  const pitlaneLossSec = Math.max(0, Number(params.pitlaneLossSec) || 0);
  const totalSec = Math.round((stationarySec + pitlaneLossSec) * 10) / 10;

  const deltaEnergyRounded = Math.round(deltaEnergyPct);
  const deltaLitersRounded = Math.round(deltaLiters);
  const neededEnergyRounded = Math.round(neededEnergyPct);
  const neededLitersRounded = Math.round(neededLiters);
  const mfdTargetLabel =
    !needsRefuel || (isElms ? deltaLitersRounded <= 0 : deltaEnergyRounded <= 0 && deltaLitersRounded <= 0)
      ? 'Sem abastec.'
      : isElms
        ? `${neededLitersRounded}L`
        : `${neededEnergyRounded}% E (${neededLitersRounded}L)`;

  return {
    stationarySec,
    pitlaneLossSec,
    totalSec,
    refuelSec: Math.round(refuelSec * 10) / 10,
    tireSec,
    tiresCount,
    swapActive,
    deltaEnergyPct: deltaEnergyRounded,
    deltaLiters: deltaLitersRounded,
    neededEnergyPct: Math.round(neededEnergyPct),
    neededLiters: Math.round(neededLiters),
    mfdTargetLabel,
  };
}

function computeCarTelemetry(eventConfig, carParams) {
  const isElms = eventConfig.championship === 'ELMS';
  const lapTimeSec = parseLapTimeToSeconds(carParams.lapTimeStr);
  const tankL = Math.max(1, Number(carParams.tankCapacityL) || 100);
  const fuelPerLap = Math.max(0.1, Number(carParams.fuelPerLapL) || 3.1);
  const energyPerLap = Math.max(0.1, Number(carParams.virtualEnergyPerLapPct) || 2.1);

  const fuelRatio = isElms ? null : fuelPerLap / energyPerLap;
  const maxLapsByFuel = Math.floor(tankL / fuelPerLap);
  const maxLapsByEnergy = isElms ? maxLapsByFuel : Math.floor(100 / energyPerLap);
  const maxStintLaps = Math.max(
    1,
    isElms ? maxLapsByFuel : maxLapsByEnergy
  );
  const limitingFactor = isElms
    ? 'Tanque (ELMS)'
    : 'Energia Virtual';
  const maxStintMin = (maxStintLaps * lapTimeSec) / 60;

  return {
    isElms,
    lapTimeSec,
    fuelRatio,
    maxLapsByFuel,
    maxLapsByEnergy,
    maxStintLaps,
    limitingFactor,
    maxStintMin,
  };
}

function computeCarSchedule({ eventConfig, car, stintMode, telemetry }) {
  const combinedParams = { ...eventConfig, ...car.carParams };
  const planPre = car.preSessions || DEFAULT_PRE_SESSIONS;
  const planOverrides = car.stintOverrides || DEFAULT_STINT_OVERRIDES;
  const activePre =
    stintMode === 'race' ? car.racePreSessions || planPre : planPre;
  const activeOverrides =
    stintMode === 'race' ? car.raceStintOverrides || planOverrides : planOverrides;

  const rows = [];
  let cursorMin = parseTimeToMinutes(combinedParams.sessionStart || DEFAULT_CAR_PARAMS.sessionStart);

  const fpDur = Math.max(0, Number(eventConfig.fpDurationMin) || 0);
  const fpLaps = Math.floor((fpDur * 60) / telemetry.lapTimeSec);
  rows.push({
    id: 'fp',
    type: 'fp',
    label: 'Free Practice',
    durationMin: fpDur,
    laps: fpLaps,
    startMin: cursorMin,
    endMin: cursorMin + fpDur,
    driver: activePre.fp?.driver || 'ND',
    pitScenario: null,
    pitDurationSec: 0,
    pitStationarySec: 0,
    pitlaneLossSec: 0,
    tiresStart: DEFAULT_FULL_TIRES,
    tiresEnd: DEFAULT_FULL_TIRES,
  });
  cursorMin += fpDur;

  const qualyDur = Math.max(0, Number(eventConfig.qualyDurationMin) || 0);
  const qualyLaps = Math.floor((qualyDur * 60) / telemetry.lapTimeSec);
  rows.push({
    id: 'qualy',
    type: 'qualy',
    label: 'Qualy',
    durationMin: qualyDur,
    laps: qualyLaps,
    startMin: cursorMin,
    endMin: cursorMin + qualyDur,
    driver: activePre.qualy?.driver || 'ND',
    plannedDriver: planPre.qualy?.driver || 'ND',
    pitScenario: null,
    pitDurationSec: 0,
    pitStationarySec: 0,
    pitlaneLossSec: 0,
    tiresStart: activePre.qualy?.tiresStart || DEFAULT_FULL_TIRES,
    tiresEnd:
      activePre.qualy?.tiresEnd ||
      activePre.qualy?.tires || { FL: 88, FR: 84, RL: 90, RR: 89 },
    tiresEndEnabled: Boolean(activePre.qualy?.tiresEndEnabled),
  });
  cursorMin += qualyDur;

  const totalRaceMin = parseDurationHHMMToMinutes(eventConfig.raceDurationStr);
  const tankCapacityL = Math.max(1, Number(combinedParams.tankCapacityL) || 100);
  const fuelPerLapL = Math.max(0.1, Number(combinedParams.fuelPerLapL) || 3.1);
  const energyPerLapPct = Math.max(0.1, Number(combinedParams.virtualEnergyPerLapPct) || 2.1);

  let remainingRaceMin = totalRaceMin;
  let currentTankL = telemetry.isElms ? tankCapacityL : telemetry.maxStintLaps * fuelPerLapL;
  let currentEnergyPct = telemetry.isElms ? 0 : 100;
  let stintNum = 1;
  let raceLapCursor = 1;
  const maxStintsGuard = 60;

  while (remainingRaceMin > 0.05 && stintNum <= maxStintsGuard) {
    const override = activeOverrides[stintNum] || {};
    const plannedOverride = planOverrides[stintNum] || {};
    const defaultDriver = DRIVERS[(stintNum - 1) % Math.min(6, DRIVERS.length)];
    const driver = override.driver || defaultDriver;
    const plannedDriver = plannedOverride.driver || defaultDriver;
    const pitScenario = override.pitScenario || '4_tires_fuel';
    const tiresStart = override.tiresStart || DEFAULT_FULL_TIRES;
    const tiresEnd = override.tiresEnd || override.tires || { FL: 72, FR: 68, RL: 76, RR: 74 };
    const tiresEndEnabled = Boolean(override.tiresEndEnabled);

    const hasCustomLaps =
      override.lapsOverride !== undefined &&
      override.lapsOverride !== null &&
      !Number.isNaN(Number(override.lapsOverride));
    const hasCustomDuration =
      override.durationMinOverride !== undefined &&
      override.durationMinOverride !== null &&
      !Number.isNaN(Number(override.durationMinOverride));
    const saveLaps = Math.max(0, Math.min(2, Number(override.saveLaps) || 0));
    const extraSaveMin = (saveLaps * telemetry.lapTimeSec) / 60;
    const rawStintMin = hasCustomLaps
      ? Math.min(
        remainingRaceMin,
        (Math.max(1, Math.round(Number(override.lapsOverride))) * telemetry.lapTimeSec) / 60
      )
      : hasCustomDuration
        ? Math.min(remainingRaceMin, Math.max(1, Number(override.durationMinOverride)))
        : Math.min(telemetry.maxStintMin + extraSaveMin, remainingRaceMin);
    const stintLaps = hasCustomLaps
      ? Math.max(1, Math.min(Math.round(Number(override.lapsOverride)), Math.max(1, Math.round((rawStintMin * 60) / telemetry.lapTimeSec))))
      : Math.max(1, Math.round((rawStintMin * 60) / telemetry.lapTimeSec));
    const saveTargetEnergyPct = telemetry.isElms
      ? null
      : Math.max(0.1, 100 / Math.max(1, stintLaps));
    const saveTargetFuelL = telemetry.isElms
      ? Math.max(0.1, tankCapacityL / Math.max(1, stintLaps))
      : Math.max(0.1, fuelPerLapL * (telemetry.maxLapsByEnergy / Math.max(1, stintLaps)));
    const startMin = cursorMin;
    const endMin = startMin + rawStintMin;

    const isLastStint = remainingRaceMin - rawStintMin <= 0.05;
    const nextOverride = activeOverrides[stintNum + 1] || {};
    const nextDefaultDriver = DRIVERS[stintNum % Math.min(6, DRIVERS.length)];
    const nextDriver = nextOverride.driver || nextDefaultDriver;
    const hasDriverSwap =
      Boolean(driver) &&
      Boolean(nextDriver) &&
      driver !== 'ND' &&
      nextDriver !== 'ND' &&
      driver !== nextDriver;

    // Fuel / energy remaining upon entering the box at the end of Stint i
    const remainingFuelL = Math.max(0, currentTankL - stintLaps * fuelPerLapL);
    const remainingEnergyPct = telemetry.isElms
      ? 0
      : Math.max(0, currentEnergyPct - stintLaps * energyPerLapPct);

    let pitDetails = {
      stationarySec: 0,
      pitlaneLossSec: 0,
      totalSec: 0,
      refuelSec: 0,
      tireSec: 0,
      tiresCount: 0,
      swapActive: false,
      deltaEnergyPct: 0,
      deltaLiters: 0,
      neededEnergyPct: 0,
      neededLiters: 0,
      mfdTargetLabel: '',
    };
    let nextStintLaps = 0;

    if (!isLastStint) {
      const remainingAfterCurrentMin = Math.max(0, remainingRaceMin - rawStintMin);
      const hasNextCustomLaps =
        nextOverride.lapsOverride !== undefined &&
        nextOverride.lapsOverride !== null &&
        !Number.isNaN(Number(nextOverride.lapsOverride));
      const hasNextCustomDuration =
        nextOverride.durationMinOverride !== undefined &&
        nextOverride.durationMinOverride !== null &&
        !Number.isNaN(Number(nextOverride.durationMinOverride));
      const nextSaveLaps = Math.max(0, Math.min(2, Number(nextOverride.saveLaps) || 0));
      const nextExtraSaveMin = (nextSaveLaps * telemetry.lapTimeSec) / 60;

      // 2-pass convergence so pit duration & next stint demand match cleanly
      let estPitMin = 0.75;
      for (let pass = 0; pass < 2; pass += 1) {
        const remForNextMin = Math.max(0.05, remainingAfterCurrentMin - estPitMin);
        const rawNextMin = hasNextCustomLaps
          ? Math.min(
            remForNextMin,
            (Math.max(1, Math.round(Number(nextOverride.lapsOverride))) * telemetry.lapTimeSec) / 60
          )
          : hasNextCustomDuration
            ? Math.min(remForNextMin, Math.max(1, Number(nextOverride.durationMinOverride)))
            : Math.min(telemetry.maxStintMin + nextExtraSaveMin, remForNextMin);
        const isNextLastStint = remForNextMin - rawNextMin <= 0.05;
        const baseNextLaps = Math.max(
          1,
          Math.ceil((rawNextMin * 60) / telemetry.lapTimeSec)
        );
        nextStintLaps = baseNextLaps + (isNextLastStint ? 1 : 0);

        const fillToMax = !isNextLastStint && !hasNextCustomDuration && !hasNextCustomLaps;
        pitDetails = calculatePitStopDetails({
          scenarioId: pitScenario,
          params: combinedParams,
          carClass: combinedParams.carClass || 'LMGT3',
          nextStintLaps,
          remainingFuelL,
          remainingEnergyPct,
          hasDriverSwap,
          fillToMax,
        });
        estPitMin = pitDetails.totalSec / 60;
      }
    }

    const isPitOverridden =
      override.pitTotalSecOverride !== undefined &&
      override.pitTotalSecOverride !== null &&
      !Number.isNaN(Number(override.pitTotalSecOverride));
    const pitStationarySec = isPitOverridden
      ? Math.max(0, Number(override.pitTotalSecOverride))
      : pitDetails.stationarySec;
    const pitDurationSec = pitStationarySec + pitDetails.pitlaneLossSec;
    const pitDurationMin = pitDurationSec / 60;
    const startLap = raceLapCursor;
    const endLap = raceLapCursor + stintLaps - 1;
    raceLapCursor = endLap + 1;

    rows.push({
      id: `stint_${stintNum}`,
      type: 'race',
      stintNum,
      label: `Stint ${String(stintNum).padStart(2, '0')}`,
      durationMin: rawStintMin,
      isDurationOverridden: hasCustomLaps || hasCustomDuration,
      isPitOverridden,
      saveLaps,
      saveTargetFuelL,
      saveTargetEnergyPct,
      laps: stintLaps,
      startLap,
      endLap,
      startMin,
      endMin,
      driver,
      plannedDriver,
      pitScenario,
      pitDurationSec,
      pitStationarySec,
      pitlaneLossSec: pitDetails.pitlaneLossSec,
      deltaEnergyPct: pitDetails.deltaEnergyPct,
      deltaLiters: pitDetails.deltaLiters,
      mfdTargetLabel: pitDetails.mfdTargetLabel,
      nextStintLaps,
      remainingFuelL,
      remainingEnergyPct,
      hasDriverSwap,
      fillToMax: !isLastStint && !(
        nextOverride.durationMinOverride !== undefined &&
        nextOverride.durationMinOverride !== null &&
        !Number.isNaN(Number(nextOverride.durationMinOverride))
      ) && remainingRaceMin - rawStintMin - pitDurationMin > telemetry.maxStintMin + 0.05,
      isLastStint,
      tiresStart,
      tiresEnd,
      tiresEndEnabled,
    });

    remainingRaceMin -= rawStintMin;
    if (!isLastStint) {
      cursorMin = endMin + pitDurationMin;
      remainingRaceMin = Math.max(0, remainingRaceMin - pitDurationMin);
      currentTankL = telemetry.isElms
        ? Math.min(tankCapacityL, remainingFuelL + pitDetails.deltaLiters)
        : remainingFuelL + pitDetails.deltaLiters;
      currentEnergyPct = telemetry.isElms
        ? 0
        : Math.min(100, remainingEnergyPct + pitDetails.deltaEnergyPct);
    } else {
      cursorMin = endMin;
    }

    stintNum += 1;
  }

  return rows;
}

function StartTireToggleButton({ corner, tireMeta, stintMode = 'race', onToggle }) {
  const mode = tireMeta?.mode || 'new';
  const tireId = stintMode === 'planning' ? '' : tireMeta?.tireId || '';
  const pct = tireMeta?.pct;
  const sourceLabel = tireMeta?.sourceLabel;
  const compound = tireMeta?.compound || null;
  const isWet = mode === 'wet' || (mode === 'keep' && Boolean(tireMeta?.isWet));

  let displayValue = compound === 'soft' ? 'SOFT' : compound === 'hard' ? 'HARD' : 'SECO';
  if (mode === 'wet') {
    displayValue = 'WET';
  } else if (stintMode === 'planning') {
    if (mode === 'keep') {
      displayValue =
        pct !== null && pct !== undefined
          ? `MANT ${pct}%`
          : compound === 'soft'
            ? 'MANT SOFT'
            : compound === 'hard'
              ? 'MANT HARD'
              : 'MANTER';
    } else if (mode === 'used') {
      displayValue = pct !== null && pct !== undefined ? `~${pct}%` : 'USADO';
    }
  } else {
    if (mode === 'keep') {
      displayValue =
        pct === 'ND' || pct === null || pct === undefined
          ? compound === 'soft'
            ? 'MANT SOFT'
            : compound === 'hard'
              ? 'MANT HARD'
              : 'MANTER'
          : `MANT ${pct}%`;
    } else if (mode === 'used') {
      displayValue = pct === 'ND' || pct === null || pct === undefined ? 'ND' : `${pct}%`;
    }
  }

  const colorClasses =
    mode === 'wet'
      ? 'bg-blue-500/20 text-sky-300 border-blue-400/50 hover:border-sky-300 hover:bg-blue-500/30'
      : mode === 'new'
        ? compound === 'soft'
          ? 'bg-rose-500/20 text-rose-300 border-rose-500/45 hover:border-rose-400 hover:bg-rose-500/30'
          : compound === 'hard'
            ? 'bg-slate-200/15 text-white border-slate-300/45 hover:border-white hover:bg-slate-200/25'
            : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40 hover:border-emerald-400 hover:bg-emerald-500/25'
        : mode === 'keep'
          ? isWet
            ? 'bg-blue-500/5 text-sky-300/75 border-blue-400/25 opacity-60 hover:opacity-90 hover:border-sky-300/60'
            : 'bg-emerald-500/5 text-emerald-400/75 border-emerald-500/25 opacity-60 hover:opacity-90 hover:border-emerald-400/60'
          : 'bg-amber-500/15 text-amber-300 border-amber-500/40 hover:border-amber-400 hover:bg-amber-500/25';

  const tooltip =
    mode === 'wet'
      ? `Pneu ${corner} (CHUVA — sem limite, não contabilizado no banco)`
      : stintMode === 'planning'
        ? `Pneu ${corner} (${displayValue}) — Clique para alternar (SECO / MANTER / USADO / CHUVA)`
        : mode === 'new'
          ? `Pneu ${corner} ${tireId} (SECO) — Clique para alternar (Manter / Usado / Chuva)`
          : mode === 'keep'
            ? `Pneu ${corner} ${tireId} (MANTIDO ${isWet ? 'CHUVA' : 'SECO'} de ${sourceLabel || 'stint anterior'}${pct && pct !== 'ND' ? ` • ${pct}%` : ''}) — Clique para alternar`
            : `Pneu ${corner} ${tireId} (USADO SECO • ${sourceLabel ? `${displayValue} de ${sourceLabel}` : displayValue}) — Clique para alternar para CHUVA`;

  return (
    <button
      type="button"
      onClick={onToggle}
      title={tooltip}
      className={`flex w-full flex-col items-center justify-center rounded-md border px-2 py-1.5 text-xs font-mono font-semibold transition-all cursor-pointer min-w-[58px] ${colorClasses}`}
    >
      <span className="text-[10px] uppercase tracking-wider opacity-90 leading-none">
        {corner}{tireId ? ` ${tireId}` : ''}
      </span>
      <span className="inline-flex items-center gap-1 tabular-nums leading-tight mt-1 text-[11px] font-bold">
        {isWet ? (
          <Droplets className="h-3 w-3 shrink-0 text-sky-300" />
        ) : (
          <Sun className="h-3 w-3 shrink-0 text-amber-300" />
        )}
        {displayValue}
      </span>
    </button>
  );
}

function TireBadgeEditor({ corner, tireId, value, onChange }) {
  const [open, setOpen] = useState(false);
  const popoverRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    function handleClickOutside(e) {
      if (popoverRef.current && !popoverRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  const numericVal = Math.min(100, Math.max(0, Number(value) || 0));

  return (
    <div className="relative flex flex-col" ref={popoverRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        title={`Editar desgaste ${corner} ${tireId || ''} (${numericVal}%)`}
        className={`flex w-full flex-col items-center justify-center rounded-md border px-2 py-1.5 text-xs font-mono font-semibold transition-all cursor-pointer min-w-[58px] ${getTireBadgeClasses(
          numericVal
        )}`}
      >
        <span className="text-[10px] uppercase tracking-wider opacity-90 leading-none">
          {corner} {tireId || ''}
        </span>
        <span className="tabular-nums leading-tight mt-1 text-[11px] font-bold">{numericVal}%</span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:mt-1.5 sm:block sm:bg-transparent sm:p-0"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div className="w-64 sm:w-48 rounded-xl sm:rounded-lg border border-slate-600 bg-slate-900 p-4 sm:p-3 shadow-2xl">
            <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-200">
              <span>
                Pneu {corner} {tireId || ''}
              </span>
              <div className="flex items-center gap-2">
                <span className={`font-mono tabular-nums ${getTireTextColor(numericVal)}`}>
                  {numericVal}%
                </span>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="sm:hidden text-slate-400 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              value={numericVal}
              onChange={(e) => onChange(Number(e.target.value))}
              className="mb-3 sm:mb-2 w-full accent-amber-500 cursor-pointer"
            />
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min="0"
                max="100"
                value={numericVal}
                onChange={(e) => {
                  const v = Math.min(100, Math.max(0, Number(e.target.value) || 0));
                  onChange(v);
                }}
                className="w-16 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-xs font-mono text-slate-100 focus:border-amber-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  onChange(100);
                  setOpen(false);
                }}
                className="flex-1 rounded bg-emerald-500/20 border border-emerald-500/40 px-2 py-1 text-[10px] font-semibold text-emerald-300 hover:bg-emerald-500/30 transition-colors"
              >
                NOVO (100%)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function loadInitialStrategyState() {
  const fallback = {
    ...normalizeMultiCarPayload(null),
    loadedFromUrl: false,
  };

  try {
    const searchParams = new URLSearchParams(window.location.search);
    const encodedState = searchParams.get('s');
    if (encodedState) {
      const decompressed = LZString.decompressFromEncodedURIComponent(encodedState);
      if (decompressed) {
        const parsed = JSON.parse(decompressed);
        if (parsed && typeof parsed === 'object') {
          const merged = normalizeMultiCarPayload(parsed);
          localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
          window.history.replaceState({}, '', window.location.pathname);
          return { ...merged, loadedFromUrl: true };
        }
      }
    }
  } catch {
    // ignore malformed URL state and fall back to localStorage
  }

  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed === 'object') {
        return {
          ...normalizeMultiCarPayload(parsed),
          loadedFromUrl: false,
        };
      }
    }
  } catch {
    // ignore storage errors
  }

  return fallback;
}

function StintModeToggleSwitch({ mode, onToggle, compact = false, large = false }) {
  const isRace = mode === 'race';
  return (
    <button
      type="button"
      onClick={onToggle}
      title="Clique para alternar entre Modo Planejamento e Modo Corrida"
      className={`relative inline-grid grid-cols-2 items-center rounded-full border border-amber-400/80 bg-amber-950/80 shadow-[0_0_16px_rgba(245,158,11,0.35)] cursor-pointer select-none ${large ? 'p-1 text-sm shadow-[0_0_24px_rgba(245,158,11,0.45)]' : compact ? 'p-0.5 text-[9px]' : 'p-0.5 text-[10px]'
        }`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute rounded-full border border-yellow-200 bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 shadow-[0_0_14px_rgba(250,204,21,0.75)] transition-all duration-200 ${large ? 'top-1 bottom-1 w-[calc(50%-4px)]' : 'top-0.5 bottom-0.5 w-[calc(50%-2px)]'
          } ${isRace
            ? large ? 'left-[calc(50%+2px)]' : 'left-[calc(50%+1px)]'
            : large ? 'left-1' : 'left-0.5'
          }`}
      />
      <span
        className={`relative z-10 text-center font-extrabold uppercase tracking-wider transition-colors ${large ? 'px-7 py-2' : compact ? 'px-2 py-0.5' : 'px-2.5 py-1'
          } ${!isRace ? 'text-slate-950' : 'text-amber-200/80'}`}
      >
        Plano
      </span>
      <span
        className={`relative z-10 text-center font-extrabold uppercase tracking-wider transition-colors ${large ? 'px-7 py-2' : compact ? 'px-2 py-0.5' : 'px-2.5 py-1'
          } ${isRace ? 'text-slate-950' : 'text-amber-200/80'}`}
      >
        Corrida
      </span>
    </button>
  );
}

const CHECKERED_BG_STYLE = {
  backgroundImage:
    'linear-gradient(45deg, rgba(255,255,255,0.06) 25%, transparent 25%), linear-gradient(-45deg, rgba(255,255,255,0.06) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(255,255,255,0.06) 75%), linear-gradient(-45deg, transparent 75%, rgba(255,255,255,0.06) 75%)',
  backgroundSize: '14px 14px',
  backgroundPosition: '0 0, 0 7px, 7px -7px, -7px 0px',
};

function CheckeredStripButton({ done, onToggle, title = 'Marcar como concluído', roundedClass = '' }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      title={done ? 'Concluído (clique para desmarcar)' : title}
      aria-pressed={done}
      className={`w-4 shrink-0 self-stretch border-l border-[#334155]/80 transition-all cursor-pointer flex items-center justify-center ${roundedClass} ${done ? 'opacity-95' : 'bg-[#0f172a]/50 hover:bg-slate-700/60'
        }`}
      style={
        done
          ? {
            backgroundImage:
              'linear-gradient(45deg, #f8fafc 25%, transparent 25%), linear-gradient(-45deg, #f8fafc 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #f8fafc 75%), linear-gradient(-45deg, transparent 75%, #f8fafc 75%)',
            backgroundSize: '8px 8px',
            backgroundPosition: '0 0, 0 4px, 4px -4px, -4px 0px',
            backgroundColor: '#0f172a',
          }
          : undefined
      }
    >
      {!done && <span className="h-3 w-0.5 rounded-full bg-slate-600/80" />}
    </button>
  );
}

const NumericKeypadContext = createContext(null);

function NumericKeypadProvider({ children }) {
  const [keypad, setKeypad] = useState(null);

  const closeKeypad = () => setKeypad(null);

  const openKeypad = ({ value, min = 0, max = Infinity, allowDecimal = true, minDigits = 0, onCommit }) => {
    const initial =
      value === undefined || value === null
        ? ''
        : minDigits > 0 && !allowDecimal
          ? String(value).padStart(minDigits, '0')
          : String(value);
    setKeypad({
      draft: initial,
      pristine: true,
      min,
      max,
      allowDecimal,
      minDigits,
      onCommit,
    });
  };

  const commitValue = (state) => {
    if (!state) return;
    const cleaned = state.draft.trim().replace(',', '.');
    let nextVal = state.min;
    if (cleaned !== '' && cleaned !== '.') {
      const parsed = Number(cleaned);
      if (!Number.isNaN(parsed)) {
        const clampedMin = Math.max(state.min, state.allowDecimal ? parsed : Math.round(parsed));
        nextVal = state.max !== undefined && state.max !== Infinity ? Math.min(state.max, clampedMin) : clampedMin;
      }
    }
    state.onCommit(nextVal);
    setKeypad(null);
  };

  const pressDigit = (d) => {
    setKeypad((prev) => {
      if (!prev) return prev;
      if (prev.pristine) {
        return { ...prev, draft: d === '.' ? '0.' : d, pristine: false };
      }
      if (d === '.') {
        if (!prev.allowDecimal || prev.draft.includes('.')) return prev;
        return { ...prev, draft: prev.draft === '' ? '0.' : `${prev.draft}.` };
      }
      return { ...prev, draft: `${prev.draft}${d}` };
    });
  };

  const pressBackspace = () => {
    setKeypad((prev) => {
      if (!prev) return prev;
      return { ...prev, draft: prev.draft.slice(0, -1), pristine: false };
    });
  };

  const pressClear = () => {
    setKeypad((prev) => (prev ? { ...prev, draft: '', pristine: false } : prev));
  };

  useEffect(() => {
    if (!keypad) return;
    const onKeyDown = (e) => {
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        pressDigit(e.key);
      } else if ((e.key === '.' || e.key === ',') && keypad.allowDecimal) {
        e.preventDefault();
        pressDigit('.');
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        pressBackspace();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        commitValue(keypad);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeKeypad();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [keypad]);

  return (
    <NumericKeypadContext.Provider value={{ openKeypad }}>
      {children}
      {keypad && (
        <div
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-[2px] p-3"
          onClick={closeKeypad}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[320px] rounded-2xl border border-[#334155] bg-[#0f172a] p-3.5 shadow-2xl"
          >
            <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-[#334155] bg-[#020617] px-3 py-2.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                {keypad.allowDecimal ? 'Decimal' : 'Inteiro'}
              </span>
              <span className="font-mono text-2xl font-extrabold tabular-nums text-white truncate">
                {keypad.draft === '' ? '0' : keypad.draft}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 font-mono text-lg font-bold">
              {['7', '8', '9', '4', '5', '6', '1', '2', '3'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => pressDigit(digit)}
                  className="rounded-xl border border-[#334155] bg-[#1e293b] py-3 text-slate-100 hover:bg-slate-700 active:scale-95 transition-all cursor-pointer"
                >
                  {digit}
                </button>
              ))}

              {keypad.allowDecimal ? (
                <>
                  <button
                    type="button"
                    onClick={() => pressDigit('.')}
                    className="rounded-xl border border-[#334155] bg-[#1e293b] py-3 text-amber-300 hover:bg-slate-700 active:scale-95 transition-all cursor-pointer"
                  >
                    .
                  </button>
                  <button
                    type="button"
                    onClick={() => pressDigit('0')}
                    className="rounded-xl border border-[#334155] bg-[#1e293b] py-3 text-slate-100 hover:bg-slate-700 active:scale-95 transition-all cursor-pointer"
                  >
                    0
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => pressDigit('0')}
                  className="col-span-2 rounded-xl border border-[#334155] bg-[#1e293b] py-3 text-slate-100 hover:bg-slate-700 active:scale-95 transition-all cursor-pointer"
                >
                  0
                </button>
              )}

              <button
                type="button"
                onClick={pressBackspace}
                className="rounded-xl border border-[#334155] bg-slate-800 py-3 text-amber-300 hover:bg-slate-700 active:scale-95 transition-all cursor-pointer"
                title="Apagar"
              >
                ⌫
              </button>
            </div>

            <div className="mt-2.5 grid grid-cols-3 gap-2 text-xs font-bold">
              <button
                type="button"
                onClick={pressClear}
                className="rounded-xl border border-[#334155] bg-slate-800/80 py-2.5 text-slate-300 hover:bg-slate-700 cursor-pointer"
              >
                Limpar
              </button>
              <button
                type="button"
                onClick={closeKeypad}
                className="rounded-xl border border-[#334155] bg-slate-800/80 py-2.5 text-slate-400 hover:bg-slate-700 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => commitValue(keypad)}
                className="rounded-xl bg-[#22c55e] py-2.5 text-slate-950 font-extrabold hover:bg-emerald-400 active:scale-95 transition-all cursor-pointer"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}
    </NumericKeypadContext.Provider>
  );
}

const FreeNumericInput = React.forwardRef(function FreeNumericInput(
  {
    value,
    onCommit,
    min = 0,
    max = Infinity,
    allowDecimal = true,
    minDigits = 0,
    className = '',
    placeholder = '',
    ...rest
  },
  ref
) {
  const keypadCtx = useContext(NumericKeypadContext);
  const formatVal = (v) => {
    if (v === undefined || v === null) return '';
    const str = String(v);
    return minDigits > 0 && !allowDecimal ? str.padStart(minDigits, '0') : str;
  };

  const [isFocused, setIsFocused] = useState(false);
  const [draft, setDraft] = useState(() => formatVal(value));

  useEffect(() => {
    if (!isFocused) {
      setDraft(formatVal(value));
    }
  }, [value, isFocused, minDigits, allowDecimal]);

  const handleChange = (e) => {
    const raw = e.target.value;
    if (allowDecimal) {
      if (/^[0-9]*[.,]?[0-9]*$/.test(raw)) {
        setDraft(raw);
      }
    } else if (/^[0-9]*$/.test(raw)) {
      setDraft(raw);
    }
  };

  const commit = () => {
    const cleaned = draft.trim().replace(',', '.');
    if (cleaned === '' || cleaned === '.') {
      setDraft(formatVal(min));
      onCommit(min);
      return;
    }
    const parsed = Number(cleaned);
    if (Number.isNaN(parsed)) {
      setDraft(formatVal(min));
      onCommit(min);
      return;
    }
    const clamped = Math.min(
      max,
      Math.max(min, allowDecimal ? parsed : Math.round(parsed))
    );
    setDraft(formatVal(clamped));
    onCommit(clamped);
  };

  const openCustomKeypad = (e) => {
    if (!keypadCtx) return;
    e.currentTarget.blur();
    keypadCtx.openKeypad({
      value,
      min,
      max,
      allowDecimal,
      minDigits,
      onCommit,
    });
  };

  return (
    <input
      ref={ref}
      type="text"
      readOnly={Boolean(keypadCtx)}
      inputMode={keypadCtx ? 'none' : allowDecimal ? 'decimal' : 'numeric'}
      value={isFocused ? draft : formatVal(value)}
      placeholder={placeholder}
      onClick={openCustomKeypad}
      onFocus={(e) => {
        if (keypadCtx) {
          openCustomKeypad(e);
          return;
        }
        setIsFocused(true);
        setDraft(formatVal(value));
      }}
      onChange={handleChange}
      onBlur={() => {
        if (keypadCtx) return;
        setIsFocused(false);
        commit();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.currentTarget.blur();
        }
      }}
      className={className}
      {...rest}
    />
  );
});

function PitScenarioIcons({ scenarioId }) {
  const tireCount = getTireCountForScenario(scenarioId);
  const hasSwap =
    scenarioId === 'driver_swap_only' ||
    scenarioId === 'swap_fuel' ||
    scenarioId === '2_tires_swap_fuel' ||
    scenarioId === '4_tires_swap_fuel';
  const hasFuel = scenarioId !== 'driver_swap_only';

  return (
    <span className="inline-flex items-center gap-1">
      {tireCount > 0 && (
        <span
          className="inline-flex items-center gap-0.5"
          title={`${tireCount} pneus`}
        >
          {Array.from({ length: tireCount }).map((_, i) => (
            <Disc
              key={i}
              className={`h-3 w-3 shrink-0 ${tireCount === 4 ? 'text-emerald-300' : 'text-amber-300'
                }`}
            />
          ))}
        </span>
      )}
      {hasSwap && <User className="h-3.5 w-3.5 shrink-0 text-sky-300" title="Troca de Piloto" />}
      {hasFuel && <Fuel className="h-3.5 w-3.5 shrink-0 text-[#eab308]" title="Abastecer" />}
    </span>
  );
}

function PitScenarioPicker({
  value,
  onChange,
  row,
  params,
  stintMode,
  compact = false,
}) {
  const [open, setOpen] = useState(false);
  const pickerRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    function handleClickOutside(e) {
      if (pickerRef.current && !pickerRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  const currentLabel = PIT_SCENARIOS.find((p) => p.id === value)?.label || '';

  return (
    <div className="relative inline-block" ref={pickerRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        title={currentLabel}
        className={`inline-flex items-center gap-1.5 rounded-md border bg-[#0f172a] transition-colors cursor-pointer ${compact ? 'px-2 py-1' : 'px-2.5 py-1'
          } ${stintMode === 'planning'
            ? 'border-indigo-500/40 hover:border-indigo-400'
            : 'border-amber-500/35 hover:border-[#eab308]'
          }`}
      >
        <PitScenarioIcons scenarioId={value} />
        <ChevronDown className="h-3 w-3 text-slate-400 shrink-0" />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:mt-1.5 sm:block sm:bg-transparent sm:p-0"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div className="w-60 sm:w-52 rounded-xl sm:rounded-lg border border-slate-600 bg-[#0f172a] p-2 shadow-2xl space-y-1">
            <div className="flex items-center justify-between px-1.5 pb-1 border-b border-[#334155] sm:hidden">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                Cenário de Pitstop
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {PIT_SCENARIOS.map((sc, idx) => {
              const active = sc.id === value;
              const sec = calculatePitStopDetails({
                scenarioId: sc.id,
                params,
                carClass: params.carClass || 'LMGT3',
                nextStintLaps: row.nextStintLaps,
                remainingFuelL: row.remainingFuelL,
                remainingEnergyPct: row.remainingEnergyPct,
                hasDriverSwap: row.hasDriverSwap,
                fillToMax: row.fillToMax,
              }).stationarySec;
              return (
                <React.Fragment key={sc.id}>
                  <button
                    type="button"
                    title={sc.label}
                    onClick={() => {
                      onChange(sc.id);
                      setOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 sm:py-1.5 text-xs transition-colors cursor-pointer ${active
                      ? 'bg-amber-500/20 border border-amber-500/50 text-white'
                      : 'hover:bg-[#1e293b] text-slate-200 border border-transparent'
                      }`}
                  >
                    <PitScenarioIcons scenarioId={sc.id} />
                    <span className="font-mono text-[11px] font-bold text-amber-300 tabular-nums">
                      {sec.toFixed(1)}s
                    </span>
                  </button>
                  {(idx === 1 || idx === 3 || idx === 5) && (
                    <div className="my-1 border-t border-[#334155]" />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Splits an HH:MM string into separate Hour and Minute numeric inputs.
 */
function SplitHourMinInput({
  value = '00:00',
  onCommit,
  maxHours = 23,
  minTotalMin = 0,
  firstRef = null,
}) {
  const [hStr, mStr] = String(value || '00:00').split(':');
  const hours = Math.min(maxHours, Math.max(0, parseInt(hStr, 10) || 0));
  const minutes = Math.min(59, Math.max(0, parseInt(mStr, 10) || 0));

  const commitParts = (nextH, nextM) => {
    let h = Math.min(maxHours, Math.max(0, Math.round(Number(nextH) || 0)));
    let m = Math.min(59, Math.max(0, Math.round(Number(nextM) || 0)));
    if (h * 60 + m < minTotalMin) {
      h = Math.floor(minTotalMin / 60);
      m = minTotalMin % 60;
    }
    onCommit(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
  };

  return (
    <div className="grid grid-cols-2 gap-1.5">
      <div className="flex items-center rounded-lg border border-[#334155] bg-[#0f172a] focus-within:border-[#eab308]">
        <span className="px-1.5 text-[10px] font-bold text-slate-500 border-r border-[#334155] select-none">
          H
        </span>
        <FreeNumericInput
          ref={firstRef}
          min={0}
          minDigits={2}
          allowDecimal={false}
          value={hours}
          onCommit={(val) => commitParts(val, minutes)}
          className="w-full bg-transparent px-1.5 py-2 text-center text-sm font-mono tabular-nums text-slate-100 focus:outline-none"
        />
      </div>
      <div className="flex items-center rounded-lg border border-[#334155] bg-[#0f172a] focus-within:border-[#eab308]">
        <span className="px-1.5 text-[10px] font-bold text-slate-500 border-r border-[#334155] select-none">
          M
        </span>
        <FreeNumericInput
          min={0}
          minDigits={2}
          allowDecimal={false}
          value={minutes}
          onCommit={(val) => commitParts(hours, val)}
          className="w-full bg-transparent px-1.5 py-2 text-center text-sm font-mono tabular-nums text-slate-100 focus:outline-none"
        />
      </div>
    </div>
  );
}

/**
 * Splits an MM:SS.mmm lap time string into Minute, Second, and Millisecond inputs.
 */
function SplitLapTimeInput({ value = '01:45.320', onCommit }) {
  const [minPart = '01', secMsPart = '45.320'] = String(value || '01:45.320').split(':');
  const [secPart = '45', msPart = '320'] = secMsPart.split('.');
  const mins = Math.min(59, Math.max(0, parseInt(minPart, 10) || 0));
  const secs = Math.min(59, Math.max(0, parseInt(secPart, 10) || 0));
  const ms = Math.min(999, Math.max(0, parseInt(msPart.padEnd(3, '0').slice(0, 3), 10) || 0));

  const commitParts = (nextMin, nextSec, nextMs) => {
    const m = Math.min(59, Math.max(0, Math.round(Number(nextMin) || 0)));
    const s = Math.min(59, Math.max(0, Math.round(Number(nextSec) || 0)));
    const mil = Math.min(999, Math.max(0, Math.round(Number(nextMs) || 0)));
    onCommit(
      `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(mil).padStart(3, '0')}`
    );
  };

  return (
    <div className="grid grid-cols-3 gap-1.5">
      <div className="flex items-center rounded-lg border border-[#334155] bg-[#0f172a] focus-within:border-[#eab308]">
        <span className="px-1.5 text-[10px] font-bold text-slate-500 border-r border-[#334155] select-none">
          Min
        </span>
        <FreeNumericInput
          min={0}
          minDigits={2}
          allowDecimal={false}
          value={mins}
          onCommit={(val) => commitParts(val, secs, ms)}
          className="w-full bg-transparent px-1 py-2 text-center text-sm font-mono tabular-nums text-slate-100 focus:outline-none"
        />
      </div>
      <div className="flex items-center rounded-lg border border-[#334155] bg-[#0f172a] focus-within:border-[#eab308]">
        <span className="px-1.5 text-[10px] font-bold text-slate-500 border-r border-[#334155] select-none">
          Seg
        </span>
        <FreeNumericInput
          min={0}
          minDigits={2}
          allowDecimal={false}
          value={secs}
          onCommit={(val) => commitParts(mins, val, ms)}
          className="w-full bg-transparent px-1 py-2 text-center text-sm font-mono tabular-nums text-slate-100 focus:outline-none"
        />
      </div>
      <div className="flex items-center rounded-lg border border-[#334155] bg-[#0f172a] focus-within:border-[#eab308]">
        <span className="px-1.5 text-[10px] font-bold text-slate-500 border-r border-[#334155] select-none">
          Ms
        </span>
        <FreeNumericInput
          min={0}
          minDigits={3}
          allowDecimal={false}
          value={ms}
          onCommit={(val) => commitParts(mins, secs, val)}
          className="w-full bg-transparent px-1 py-2 text-center text-sm font-mono tabular-nums text-slate-100 focus:outline-none"
        />
      </div>
    </div>
  );
}

function normalizeRaceDurationStr(raw) {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '06:00';
  if (trimmed.includes(':')) {
    const [hRaw, mRaw] = trimmed.split(':');
    const h = Math.max(0, parseInt(hRaw, 10) || 0);
    const m = Math.min(59, Math.max(0, parseInt(mRaw, 10) || 0));
    if (h === 0 && m === 0) return '00:10';
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return '06:00';
  if (digits.length <= 2) {
    const h = Math.max(0, parseInt(digits, 10) || 0);
    if (h === 0) return '00:10';
    return `${String(h).padStart(2, '0')}:00`;
  }
  const h = parseInt(digits.slice(0, -2), 10) || 0;
  const m = Math.min(59, parseInt(digits.slice(-2), 10) || 0);
  if (h === 0 && m === 0) return '00:10';
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function normalizeLapTimeStr(raw) {
  const trimmed = (raw || '').trim().replace(',', '.');
  if (!trimmed) return '01:45.320';
  const totalSec = parseLapTimeToSeconds(trimmed);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec - mins * 60;
  const wholeSecs = Math.floor(secs);
  const ms = Math.round((secs - wholeSecs) * 1000);
  return `${String(mins).padStart(2, '0')}:${String(wholeSecs).padStart(2, '0')}.${String(
    ms
  ).padStart(3, '0')}`;
}

function FreeFormattedTextInput({
  value,
  onCommit,
  normalize,
  placeholder = '',
  className = '',
  inputMode = 'text',
}) {
  const [isFocused, setIsFocused] = useState(false);
  const [draft, setDraft] = useState(() => value || '');

  useEffect(() => {
    if (!isFocused) {
      setDraft(value || '');
    }
  }, [value, isFocused]);

  return (
    <input
      type="text"
      inputMode={inputMode}
      placeholder={placeholder}
      value={isFocused ? draft : value || ''}
      onFocus={() => {
        setIsFocused(true);
        setDraft(value || '');
      }}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        setIsFocused(false);
        const normalized = normalize ? normalize(draft) : draft.trim();
        setDraft(normalized);
        onCommit(normalized);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.currentTarget.blur();
        }
      }}
      className={className}
    />
  );
}

/**
 * Triggers subtle mobile haptic vibration when supported (Android / PWA browsers).
 */
function triggerHaptic(pattern = 14) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // ignore unsupported environments
  }
}

export default function App() {
  const initialStateRef = useRef(null);
  if (!initialStateRef.current) {
    initialStateRef.current = loadInitialStrategyState();
  }

  const [eventConfig, setEventConfig] = useState(() => initialStateRef.current.eventConfig);
  const [carOrder, setCarOrder] = useState(() => initialStateRef.current.carOrder);
  const [activeCarId, setActiveCarId] = useState(() => initialStateRef.current.activeCarId);
  const [cars, setCars] = useState(() => initialStateRef.current.cars);
  const [eventSignups, setEventSignups] = useState(
    () => initialStateRef.current.eventSignups || {}
  );
  const [raceHistory, setRaceHistory] = useState(
    () => initialStateRef.current.raceHistory || { driverTotals: {}, races: [], driverEntries: {} }
  );
  const [selectedRankingDriver, setSelectedRankingDriver] = useState(null);
  const [driverModalTab, setDriverModalTab] = useState('history');
  const [showAddTrophyForm, setShowAddTrophyForm] = useState(false);
  const [editingTrophyId, setEditingTrophyId] = useState(null);
  const [showAddSocialForm, setShowAddSocialForm] = useState(false);
  const [socialDraft, setSocialDraft] = useState({
    network: 'instagram',
    url: '',
    label: '',
  });
  const [showEditProfileForm, setShowEditProfileForm] = useState(false);
  const [profileDraft, setProfileDraft] = useState({
    birthDate: '',
    steamId: '',
    email: '',
  });
  const [trophyDraft, setTrophyDraft] = useState({
    eventName: '',
    position: '',
    date: '',
    category: '',
    simulator: 'LMU',
    photoDataUrl: '',
  });
  const [trophyPhotoPreview, setTrophyPhotoPreview] = useState(null);
  const [selectedEnduranceRace, setSelectedEnduranceRace] = useState(null);
  const [tiresEndModalTarget, setTiresEndModalTarget] = useState(null);
  const [showRaceRankingModal, setShowRaceRankingModal] = useState(false);
  const [desktopRankingTab, setDesktopRankingTab] = useState('drivers');

  const activeCar = useMemo(
    () => cars[activeCarId] || cars[carOrder[0]] || createDefaultCarState('car-1', true),
    [cars, activeCarId, carOrder]
  );

  const params = useMemo(
    () => ({
      ...DEFAULT_EVENT_CONFIG,
      ...eventConfig,
      ...DEFAULT_CAR_PARAMS,
      ...(activeCar?.carParams || {}),
    }),
    [eventConfig, activeCar]
  );

  const preSessions = activeCar?.preSessions || DEFAULT_PRE_SESSIONS;
  const stintOverrides = activeCar?.stintOverrides || DEFAULT_STINT_OVERRIDES;
  const racePreSessions = activeCar?.racePreSessions ?? null;
  const raceStintOverrides = activeCar?.raceStintOverrides ?? null;
  const completedItems = activeCar?.completedItems || {};

  const updateActiveCar = (updater) => {
    setCars((prev) => {
      const targetId = prev[activeCarId] ? activeCarId : carOrder[0];
      const currentCar = prev[targetId];
      if (!currentCar) return prev;
      return {
        ...prev,
        [targetId]: typeof updater === 'function' ? updater(currentCar) : { ...currentCar, ...updater },
      };
    });
  };

  const setParams = (updater) => {
    const nextMerged = typeof updater === 'function' ? updater(params) : updater;
    const nextGlobal = {};
    const nextCar = {};
    Object.keys(nextMerged).forEach((k) => {
      if (GLOBAL_PARAM_KEYS.has(k)) {
        nextGlobal[k] = nextMerged[k];
      } else {
        nextCar[k] = nextMerged[k];
      }
    });
    setEventConfig((prev) => ({ ...prev, ...nextGlobal }));
    updateActiveCar((car) => ({
      ...car,
      carParams: { ...car.carParams, ...nextCar },
    }));
  };

  const setPreSessions = (updater) => {
    updateActiveCar((car) => ({
      ...car,
      preSessions: typeof updater === 'function' ? updater(car.preSessions || DEFAULT_PRE_SESSIONS) : updater,
    }));
  };

  const setStintOverrides = (updater) => {
    updateActiveCar((car) => ({
      ...car,
      stintOverrides: typeof updater === 'function' ? updater(car.stintOverrides || DEFAULT_STINT_OVERRIDES) : updater,
    }));
  };

  const setRacePreSessions = (updater) => {
    updateActiveCar((car) => ({
      ...car,
      racePreSessions: typeof updater === 'function' ? updater(car.racePreSessions) : updater,
    }));
  };

  const setRaceStintOverrides = (updater) => {
    updateActiveCar((car) => ({
      ...car,
      raceStintOverrides: typeof updater === 'function' ? updater(car.raceStintOverrides) : updater,
    }));
  };

  const setCompletedItems = (updater) => {
    updateActiveCar((car) => ({
      ...car,
      completedItems: typeof updater === 'function' ? updater(car.completedItems || {}) : updater,
    }));
  };

  const [copied, setCopied] = useState(false);
  const [whatsAppExportModalOpen, setWhatsAppExportModalOpen] = useState(false);
  const [mobileParamsOpen, setMobileParamsOpen] = useState(true);
  const [mobileFuelOpen, setMobileFuelOpen] = useState(true);
  const [mobilePage, setMobilePage] = useState(1);
  const [mobileNavSection, setMobileNavSection] = useState('tires');
  const prevMobilePageRef = useRef(1);
  const mobilePagerRef = useRef(null);
  const mobilePagerInitRef = useRef(false);
  const mobileSessionStartRef = useRef(null);
  const mobileAvailableTiresRef = useRef(null);
  const mobileCarTrackRef = useRef(null);
  const mobileCalendarRef = useRef(null);
  const desktopCalendarRef = useRef(null);
  const [selectedTireCornerModal, setSelectedTireCornerModal] = useState(null);
  const [circuitModalOpen, setCircuitModalOpen] = useState(false);
  const [overviewModalOpen, setOverviewModalOpen] = useState(false);
  const [pitInfoModalOpen, setPitInfoModalOpen] = useState(false);
  const [fuelInfoModalOpen, setFuelInfoModalOpen] = useState(false);
  const [desktopParamSections, setDesktopParamSections] = useState({
    car_track: true,
    date_time: false,
    fuel_energy: false,
    tires_pit: false,
  });
  const [desktopSidebarTab, setDesktopSidebarTab] = useState('params');
  const toggleDesktopParamSection = (key) => {
    setDesktopParamSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };
  const [cloneModalOpen, setCloneModalOpen] = useState(false);
  const [carLineupModalOpen, setCarLineupModalOpen] = useState(false);
  const [tireWearCalcOpen, setTireWearCalcOpen] = useState(false);
  const [wearCalcLaps, setWearCalcLaps] = useState(10);
  const [wearCalcMode, setWearCalcMode] = useState('remaining');
  const [wearCalcValues, setWearCalcValues] = useState({ FL: 90, FR: 88, RL: 92, RR: 91 });
  const [wearCalcDriver, setWearCalcDriver] = useState(() => DRIVERS[0]);
  const [headerTireView, setHeaderTireView] = useState('wear');
  const [calendarEventModal, setCalendarEventModal] = useState(null);
  const [signupDriverDraft, setSignupDriverDraft] = useState(() => DRIVERS[0]);
  const [signupClassesDraft, setSignupClassesDraft] = useState(['Hypercar']);
  const [headerEventIdx, setHeaderEventIdx] = useState(0);
  const [expandedStintId, setExpandedStintId] = useState(null);
  const [desktopExpandedStints, setDesktopExpandedStints] = useState({});
  const [stintMode, setStintMode] = useState('planning'); // 'planning' | 'race'
  const [confirmDialog, setConfirmDialog] = useState(null);
  const [tirePitModalRowId, setTirePitModalRowId] = useState(null);
  const [toast, setToast] = useState(() =>
    initialStateRef.current.loadedFromUrl
      ? { message: 'Estratégia carregada pelo link compartilhado!', type: 'success' }
      : null
  );

  const [roomPin, setRoomPin] = useState(() => {
    try {
      const raw = localStorage.getItem(ROOM_PIN_STORAGE_KEY) || '';
      return raw.trim().toUpperCase().replace(/^PIN[\s:=-]*/i, '').replace(/\s+/g, '');
    } catch {
      return '';
    }
  });
  const [pinDraft, setPinDraft] = useState(roomPin);
  const [liveRoomEnabled, setLiveRoomEnabled] = useState(() => Boolean(roomPin.trim()));
  const [roomModalOpen, setRoomModalOpen] = useState(false);
  const [syncStatus, setSyncStatus] = useState('local'); // 'local' | 'connecting' | 'live' | 'error'
  const [livePeersCount, setLivePeersCount] = useState(1);
  const isPinLocked = !roomPin.trim() || !liveRoomEnabled;

  const isApplyingRemoteRef = useRef(false);
  const hasCompletedInitialRoomSyncRef = useRef(false);
  const syncTimeoutRef = useRef(null);
  const toastTimeoutRef = useRef(null);

  const showToast = (message, type = 'success') => {
    triggerHaptic(type === 'error' ? [20, 30, 20] : [12, 24, 14]);
    setToast({ message, type });
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    toastTimeoutRef.current = setTimeout(() => setToast(null), 3000);
  };

  // Global mobile haptic feedback on button taps and form/input changes
  useEffect(() => {
    const handleGlobalClick = (e) => {
      const target = e.target?.closest?.(
        'button, a, [role="button"], input[type="checkbox"], input[type="radio"]'
      );
      if (!target || target.disabled) return;
      triggerHaptic(14);
    };
    const handleGlobalChange = (e) => {
      const target = e.target;
      if (!target) return;
      if (target.matches?.('select, input, textarea')) {
        triggerHaptic(18);
      }
    };
    document.addEventListener('click', handleGlobalClick, { capture: true, passive: true });
    document.addEventListener('change', handleGlobalChange, { capture: true, passive: true });
    return () => {
      document.removeEventListener('click', handleGlobalClick, { capture: true });
      document.removeEventListener('change', handleGlobalChange, { capture: true });
    };
  }, []);

  useEffect(() => {
    if (stintMode !== 'planning') {
      setHeaderTireView('best');
      return;
    }
    const timer = setInterval(() => {
      setHeaderTireView((prev) => (prev === 'wear' ? 'best' : 'wear'));
    }, 5000);
    return () => clearInterval(timer);
  }, [stintMode]);

  useEffect(() => {
    if (initialStateRef.current?.loadedFromUrl) {
      const t = setTimeout(() => setToast(null), 3500);
      return () => clearTimeout(t);
    }
  }, []);

  const buildMultiCarPayload = () => ({
    version: 2,
    eventConfig,
    carOrder,
    activeCarId,
    cars,
    eventSignups,
    raceHistory,
  });

  const applyNormalizedState = (normalized, preserveActiveCar = false) => {
    setEventConfig(normalized.eventConfig);
    setCarOrder(normalized.carOrder);
    setCars(normalized.cars);
    setActiveCarId((prevActive) =>
      preserveActiveCar && normalized.carOrder.includes(prevActive)
        ? prevActive
        : normalized.activeCarId
    );
    if (normalized.eventSignups) {
      setEventSignups(normalized.eventSignups);
    }
    if (normalized.raceHistory) {
      setRaceHistory(normalized.raceHistory);
    }
  };

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          version: 2,
          eventConfig,
          carOrder,
          activeCarId,
          cars,
          eventSignups,
          raceHistory,
        })
      );
    } catch {
      // ignore quota errors
    }
    try {
      localStorage.setItem(EVENT_SIGNUPS_STORAGE_KEY, JSON.stringify(eventSignups));
    } catch {
      // ignore quota errors
    }
  }, [eventConfig, carOrder, activeCarId, cars, eventSignups, raceHistory]);

  // Supabase Realtime Subscription (when configured and live room enabled)
  useEffect(() => {
    hasCompletedInitialRoomSyncRef.current = false;
    if (!isSupabaseConfigured || !supabase || !liveRoomEnabled || !roomPin.trim()) {
      setSyncStatus('local');
      setLivePeersCount(1);
      return;
    }

    const activePin = roomPin.trim().toUpperCase();
    let cancelled = false;
    setSyncStatus('connecting');

    async function initRoom() {
      try {
        const { data, error } = await supabase
          .from('race_strategies')
          .select('strategy_data, updated_by')
          .eq('room_pin', activePin)
          .maybeSingle();

        if (cancelled) return;
        if (error) {
          setSyncStatus('error');
          showToast('Erro ao conectar na sala ao vivo. Usando Modo Local.', 'error');
          return;
        }

        if (data?.strategy_data) {
          isApplyingRemoteRef.current = true;
          const normalized = normalizeMultiCarPayload(data.strategy_data);
          applyNormalizedState(normalized, true);
          setTimeout(() => {
            isApplyingRemoteRef.current = false;
            hasCompletedInitialRoomSyncRef.current = true;
          }, 80);
        } else {
          await supabase.from('race_strategies').upsert(
            {
              room_pin: activePin,
              strategy_data: buildMultiCarPayload(),
              updated_by: CLIENT_INSTANCE_ID,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'room_pin' }
          );
          hasCompletedInitialRoomSyncRef.current = true;
        }
      } catch {
        if (!cancelled) setSyncStatus('error');
      }
    }

    initRoom();

    const channel = supabase
      .channel(`pitwall-room-${activePin}`, {
        config: {
          presence: {
            key: CLIENT_INSTANCE_ID,
          },
        },
      })
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'race_strategies',
          filter: `room_pin=eq.${activePin}`,
        },
        (payload) => {
          const record = payload.new;
          if (!record?.strategy_data || record.updated_by === CLIENT_INSTANCE_ID) return;
          isApplyingRemoteRef.current = true;
          const normalized = normalizeMultiCarPayload(record.strategy_data);
          applyNormalizedState(normalized, true);
          setTimeout(() => {
            isApplyingRemoteRef.current = false;
          }, 50);
        }
      )
      .on('presence', { event: 'sync' }, () => {
        if (cancelled) return;
        const state = channel.presenceState();
        setLivePeersCount(Math.max(1, Object.keys(state).length));
      })
      .subscribe(async (status) => {
        if (cancelled) return;
        if (status === 'SUBSCRIBED') {
          setSyncStatus('live');
          try {
            await channel.track({ online_at: new Date().toISOString() });
          } catch {
            // Ignore presence track errors
          }
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setSyncStatus('error');
        }
      });

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [liveRoomEnabled, roomPin]);

  // Debounced push of local edits to Supabase when live room is active
  useEffect(() => {
    if (
      !isSupabaseConfigured ||
      !supabase ||
      !liveRoomEnabled ||
      syncStatus !== 'live' ||
      isApplyingRemoteRef.current ||
      !hasCompletedInitialRoomSyncRef.current
    ) {
      return;
    }

    const activePin = roomPin.trim().toUpperCase();
    if (!activePin) return;

    if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
    syncTimeoutRef.current = setTimeout(async () => {
      try {
        const { error: upsertErr } = await supabase.from('race_strategies').upsert(
          {
            room_pin: activePin,
            strategy_data: buildMultiCarPayload(),
            updated_by: CLIENT_INSTANCE_ID,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'room_pin' }
        );
        if (upsertErr) {
          showToast('Falha ao salvar na sala ao vivo. Verifique a conexão.', 'error');
        }
      } catch {
        // Keep local state intact on transient network failure
      }
    }, 400);

    return () => {
      if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
    };
  }, [
    eventConfig,
    carOrder,
    activeCarId,
    cars,
    eventSignups,
    raceHistory,
    liveRoomEnabled,
    syncStatus,
    roomPin,
  ]);

  const handleParamChange = (key, value) => {
    if (GLOBAL_PARAM_KEYS.has(key)) {
      setEventConfig((prev) => ({ ...prev, [key]: value }));
    } else {
      updateActiveCar((car) => ({
        ...car,
        carParams: { ...car.carParams, [key]: value },
      }));
    }
  };

  const handleUpdateCarLabel = (slotId, nextLabel) => {
    setCars((prev) => {
      const target = prev[slotId];
      if (!target) return prev;
      return {
        ...prev,
        [slotId]: { ...target, label: nextLabel },
      };
    });
  };

  const handleAddCar = () => {
    if (carOrder.length >= 4) {
      showToast('Limite máximo de 4 carros simultâneos atingido.', 'warning');
      return;
    }
    const nextSlot = ALL_CAR_SLOT_IDS.find((id) => !carOrder.includes(id));
    if (!nextSlot) return;
    const newCar = createDefaultCarState(nextSlot, false);
    setCars((prev) => ({ ...prev, [nextSlot]: newCar }));
    setCarOrder((prev) => [...prev, nextSlot]);
    setActiveCarId(nextSlot);
    showToast(`${newCar.label} adicionado ao painel!`, 'success');
  };

  const handleRemoveCar = (slotId) => {
    if (carOrder.length <= 1) {
      showToast('Pelo menos 1 carro deve permanecer ativo.', 'warning');
      return;
    }
    const targetCar = cars[slotId];
    setConfirmDialog({
      title: `Remover ${targetCar?.label || slotId}`,
      message: `Deseja remover o carro "${targetCar?.label || slotId}" desta corrida? Os stints e configurações dele serão excluídos.`,
      confirmLabel: 'Remover Carro',
      tone: 'red',
      onConfirm: () => {
        const nextOrder = carOrder.filter((id) => id !== slotId);
        setCarOrder(nextOrder);
        setCars((prev) => {
          const copy = { ...prev };
          delete copy[slotId];
          return copy;
        });
        if (activeCarId === slotId) {
          setActiveCarId(nextOrder[0]);
        }
        showToast(`${targetCar?.label || slotId} removido.`, 'warning');
      },
    });
  };

  const handleCloneCarStrategy = (targetCarId) => {
    if (!targetCarId || targetCarId === activeCarId || !cars[targetCarId]) return;
    const sourceCar = activeCar;
    const targetCar = cars[targetCarId];

    const mergePreservingDrivers = (sourcePre, targetPre) => {
      const cloned = JSON.parse(JSON.stringify(sourcePre || DEFAULT_PRE_SESSIONS));
      if (cloned.fp) cloned.fp.driver = targetPre?.fp?.driver || 'ND';
      if (cloned.qualy) cloned.qualy.driver = targetPre?.qualy?.driver || 'ND';
      return cloned;
    };

    const mergeOverridesPreservingDrivers = (sourceOvr, targetOvr) => {
      const cloned = JSON.parse(JSON.stringify(sourceOvr || {}));
      Object.keys(cloned).forEach((k) => {
        if (cloned[k] && typeof cloned[k] === 'object') {
          cloned[k].driver = targetOvr?.[k]?.driver || 'ND';
        }
      });
      return cloned;
    };

    setCars((prev) => ({
      ...prev,
      [targetCarId]: {
        ...prev[targetCarId],
        carParams: JSON.parse(JSON.stringify(sourceCar.carParams)),
        preSessions: mergePreservingDrivers(sourceCar.preSessions, targetCar.preSessions),
        stintOverrides: mergeOverridesPreservingDrivers(
          sourceCar.stintOverrides,
          targetCar.stintOverrides
        ),
        racePreSessions: sourceCar.racePreSessions
          ? mergePreservingDrivers(sourceCar.racePreSessions, targetCar.racePreSessions)
          : null,
        raceStintOverrides: sourceCar.raceStintOverrides
          ? mergeOverridesPreservingDrivers(
            sourceCar.raceStintOverrides,
            targetCar.raceStintOverrides
          )
          : null,
      },
    }));
    setCloneModalOpen(false);
    showToast(
      `Estratégia de "${sourceCar.label}" copiada para "${targetCar.label}" (pilotos preservados)!`,
      'success'
    );
  };

  const buildClearedSessions = () => {
    const clearedPre = {
      fp: {
        driver: 'ND',
        tiresStart: { ...DEFAULT_FULL_TIRES },
        tiresEnd: { ...DEFAULT_FULL_TIRES },
      },
      qualy: {
        driver: 'ND',
        tiresStart: { ...DEFAULT_FULL_TIRES },
        tiresEnd: { ...DEFAULT_FULL_TIRES },
        tiresEndEnabled: false,
      },
    };
    const clearedOverrides = {};
    for (let i = 1; i <= 60; i += 1) {
      clearedOverrides[i] = {
        driver: 'ND',
        pitScenario: '4_tires_fuel',
        tiresStart: { ...DEFAULT_FULL_TIRES },
        tiresEnd: { ...DEFAULT_FULL_TIRES },
        tiresEndEnabled: false,
      };
    }
    return { clearedPre, clearedOverrides };
  };

  const handleReset = () => {
    setConfirmDialog({
      title: 'Resetar Parâmetros da Corrida',
      message:
        'Deseja mesmo resetar os Parâmetros da Corrida para os valores padrão? Os stints não serão alterados.',
      confirmLabel: 'Resetar Parâmetros',
      tone: 'amber',
      onConfirm: () => {
        setEventConfig((prev) => ({
          ...prev,
          circuitId: 'interlagos',
          raceDurationStr: '08:00',
          fpDurationMin: 5,
          qualyDurationMin: 15,
        }));
        updateActiveCar((car) => ({
          ...car,
          label: 'FTR #41',
          selectedDrivers: [],
          carParams: {
            ...DEFAULT_CAR_PARAMS,
            raceDate: DEFAULT_CAR_PARAMS.raceDate,
            sessionStart: '16:00',
            carClass: 'LMGT3',
            carId: 'porsche-911-lmgt3',
            tankCapacityL: 90,
            fuelPerLapL: 3.5,
            virtualEnergyPerLapPct: 3.5,
            availableTires: 32,
            pitlaneLossSec: 30,
            tireWearPerLapPct: { FL: 1, FR: 1, RL: 1, RR: 1 },
          },
        }));
        showToast('Parâmetros da corrida resetados!', 'success');
      },
    });
  };

  const handleToggleStintMode = () => {
    if (stintMode === 'planning') {
      if (!racePreSessions || !raceStintOverrides) {
        const { clearedPre, clearedOverrides } = buildClearedSessions();
        if (!racePreSessions) setRacePreSessions(clearedPre);
        if (!raceStintOverrides) setRaceStintOverrides(clearedOverrides);
      }
      setExpandedStintId(null);
      setStintMode('race');
    } else {
      setExpandedStintId(null);
      setStintMode('planning');
    }
  };

  const handleExportPlanningToRace = () => {
    setConfirmDialog({
      title: 'Exportar Planejamento para Corrida',
      message:
        'Deseja exportar o Planejamento para o Modo Corrida? Isso substituirá os dados atuais da corrida.',
      confirmLabel: 'Exportar para Corrida',
      tone: 'emerald',
      onConfirm: () => {
        setRacePreSessions(JSON.parse(JSON.stringify(preSessions)));
        setRaceStintOverrides(JSON.parse(JSON.stringify(stintOverrides)));
        setExpandedStintId(null);
        setStintMode('race');
        showToast('Planejamento exportado para o Modo Corrida!', 'success');
      },
    });
  };

  const handleClearPlanning = () => {
    setConfirmDialog({
      title: 'Limpar Dados de Planejamento',
      message:
        'Deseja mesmo apagar todos os dados do Planejamento? Os pilotos voltarão para ND e os pneus para NOVO.',
      confirmLabel: 'Limpar Planejamento',
      tone: 'red',
      onConfirm: () => {
        const { clearedPre, clearedOverrides } = buildClearedSessions();
        setPreSessions(clearedPre);
        setStintOverrides(clearedOverrides);
        showToast('Dados de planejamento limpos!', 'warning');
      },
    });
  };

  const handleClearRace = () => {
    setConfirmDialog({
      title: 'Limpar Dados da Corrida',
      message:
        'Deseja mesmo apagar todos os dados registrados no Modo Corrida? O Planejamento original será preservado.',
      confirmLabel: 'Limpar Corrida',
      tone: 'red',
      onConfirm: () => {
        const { clearedPre, clearedOverrides } = buildClearedSessions();
        setRacePreSessions(clearedPre);
        setRaceStintOverrides(clearedOverrides);
        setCompletedItems({});
        showToast('Dados da corrida limpos!', 'warning');
      },
    });
  };

  const normalizeFinishPosition = (pos) => {
    if (pos === 'DNF') return 'DNF';
    if (pos === null || pos === undefined || pos === '') return null;
    const n = Math.round(Number(pos));
    return Number.isNaN(n) || n < 1 ? null : n;
  };

  const formatFinishPositionLabel = (pos) => {
    if (pos === 'DNF') return 'DNF';
    if (!pos) return '—';
    const str = String(pos).trim();
    return /^P/i.test(str) ? str.toUpperCase() : `P${str}`;
  };

  const getFinishPositionBadgeClass = (pos) => {
    if (pos === 'DNF') return 'bg-red-500/20 text-red-300 border border-red-500/40';
    if (pos === 1) return 'bg-amber-500/20 text-[#eab308] border border-amber-500/40';
    if (pos === 2) return 'bg-slate-400/20 text-slate-200 border border-slate-400/40';
    if (pos === 3) return 'bg-orange-500/20 text-orange-300 border border-orange-500/40';
    return 'bg-slate-800 text-slate-300 border border-[#334155]';
  };

  const getFinishPositionSortRank = (pos) => {
    if (pos === 'DNF') return 998;
    const n = Number(pos);
    return !n || Number.isNaN(n) ? 999 : n;
  };

  const applyRaceHistoryDelta = ({ driver, lapsDelta, stintsDelta }) => {
    if (!driver || driver === 'ND' || (lapsDelta === 0 && stintsDelta === 0)) return;
    const raceDate = params.raceDate || new Date().toISOString().slice(0, 10);
    const circuitName = selectedCircuit.name;
    const finishPos = normalizeFinishPosition(activeCar?.raceFinishPosition);

    setRaceHistory((prev) => {
      const prevTotals = prev?.driverTotals || {};
      const curTotal = prevTotals[driver] || { laps: 0, stints: 0 };
      const nextLaps = Math.max(0, (Number(curTotal.laps) || 0) + lapsDelta);
      const nextStints = Math.max(0, (Number(curTotal.stints) || 0) + stintsDelta);

      const prevEntriesMap = prev?.driverEntries || {};
      const prevList = Array.isArray(prevEntriesMap[driver]) ? [...prevEntriesMap[driver]] : [];
      const existingIdx = prevList.findIndex(
        (e) =>
          e.date === raceDate &&
          e.circuit === circuitName &&
          (!e.carId || e.carId === activeCar.id)
      );
      if (existingIdx >= 0) {
        const updatedLaps = Math.max(0, (Number(prevList[existingIdx].laps) || 0) + lapsDelta);
        const updatedStints = Math.max(
          0,
          (Number(prevList[existingIdx].stints) || 0) + stintsDelta
        );
        if (updatedLaps === 0 && updatedStints === 0) {
          prevList.splice(existingIdx, 1);
        } else {
          prevList[existingIdx] = {
            ...prevList[existingIdx],
            carId: activeCar.id,
            laps: updatedLaps,
            stints: updatedStints,
            ...(finishPos ? { position: finishPos } : {}),
          };
        }
      } else if (lapsDelta > 0 || stintsDelta > 0) {
        prevList.unshift({
          date: raceDate,
          circuit: circuitName,
          carId: activeCar.id,
          laps: Math.max(0, lapsDelta),
          stints: Math.max(0, stintsDelta),
          ...(finishPos ? { position: finishPos } : {}),
        });
      }

      const prevRaces = Array.isArray(prev?.races) ? [...prev.races] : [];
      const raceId = `${raceDate}_${selectedCircuit.id}_${activeCar.id}`;
      const raceIdx = prevRaces.findIndex((r) => r.id === raceId);
      if (raceIdx >= 0) {
        const curRace = { ...prevRaces[raceIdx] };
        const driversList = Array.isArray(curRace.drivers) ? [...curRace.drivers] : [];
        const dIdx = driversList.findIndex((d) => d.driver === driver);
        if (dIdx >= 0) {
          const nextDLaps = Math.max(0, (Number(driversList[dIdx].laps) || 0) + lapsDelta);
          const nextDStints = Math.max(0, (Number(driversList[dIdx].stints) || 0) + stintsDelta);
          if (nextDLaps === 0 && nextDStints === 0) {
            driversList.splice(dIdx, 1);
          } else {
            driversList[dIdx] = { ...driversList[dIdx], laps: nextDLaps, stints: nextDStints };
          }
        } else if (lapsDelta > 0 || stintsDelta > 0) {
          driversList.push({
            driver,
            laps: Math.max(0, lapsDelta),
            stints: Math.max(0, stintsDelta),
          });
        }
        curRace.drivers = driversList.sort((a, b) => (Number(b.laps) || 0) - (Number(a.laps) || 0));
        if (finishPos) curRace.position = finishPos;
        curRace.totalLaps = driversList.reduce((acc, d) => acc + (Number(d.laps) || 0), 0);
        curRace.totalStints = driversList.reduce((acc, d) => acc + (Number(d.stints) || 0), 0);
        prevRaces[raceIdx] = curRace;
      } else if (lapsDelta > 0 || stintsDelta > 0) {
        prevRaces.unshift({
          id: raceId,
          date: raceDate,
          circuit: circuitName,
          carId: activeCar.id,
          carLabel: activeCar.label,
          carClass: params.carClass || 'LMGT3',
          position: finishPos,
          totalLaps: Math.max(0, lapsDelta),
          totalStints: Math.max(0, stintsDelta),
          drivers: [
            { driver, laps: Math.max(0, lapsDelta), stints: Math.max(0, stintsDelta) },
          ],
        });
      }

      return {
        ...(prev || {}),
        races: prevRaces,
        driverTotals: {
          ...prevTotals,
          [driver]: { laps: nextLaps, stints: nextStints },
        },
        driverEntries: {
          ...prevEntriesMap,
          [driver]: prevList,
        },
      };
    });
  };

  const setStintSaveLaps = (stintNum, nextSaveVal) => {
    if (stintMode !== 'planning') return;
    const nextSave = Math.max(0, Math.min(2, Number(nextSaveVal) || 0));
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(10);
    }
    setStintOverrides((prev) => {
      const current = prev[stintNum] || {};
      const nextEntry = {
        ...current,
        saveLaps: nextSave,
      };
      delete nextEntry.lapsOverride;
      delete nextEntry.durationMinOverride;
      return {
        ...prev,
        [stintNum]: nextEntry,
      };
    });
  };

  const toggleCompletedItem = (key) => {
    const wasDone = Boolean(completedItems[key]);
    setCompletedItems((prev) => ({ ...prev, [key]: !prev[key] }));

    if (stintMode === 'race' && typeof key === 'string' && key.startsWith('stint_')) {
      const row = enrichedSchedule.find((r) => r.id === key);
      if (row && row.type === 'race' && row.driver && row.driver !== 'ND') {
        const deltaSign = wasDone ? -1 : 1;
        const stintLaps = row.laps || 0;
        applyRaceHistoryDelta({
          driver: row.driver,
          lapsDelta: deltaSign * stintLaps,
          stintsDelta: deltaSign,
        });

        if (!wasDone) {
          showToast(`Gravado no ranking: ${row.driver} (+${stintLaps}v)`, 'success');
        } else {
          showToast(`Removido do ranking: ${row.driver} (-${stintLaps}v)`, 'info');
        }
      }
    }
  };

  const updateCarRaceFinishPosition = (nextPos) => {
    const cleanPos = normalizeFinishPosition(nextPos);

    updateActiveCar((car) => ({
      ...car,
      raceFinishPosition: cleanPos,
    }));

    const raceDate = params.raceDate || new Date().toISOString().slice(0, 10);
    const circuitName = selectedCircuit.name;
    const raceId = `${raceDate}_${selectedCircuit.id}_${activeCar.id}`;

    setRaceHistory((prev) => {
      const prevEntriesMap = prev?.driverEntries || {};
      const nextEntriesMap = { ...prevEntriesMap };
      Object.keys(nextEntriesMap).forEach((drv) => {
        if (!Array.isArray(nextEntriesMap[drv])) return;
        nextEntriesMap[drv] = nextEntriesMap[drv].map((ent) =>
          ent.date === raceDate &&
            ent.circuit === circuitName &&
            (!ent.carId || ent.carId === activeCar.id)
            ? { ...ent, carId: activeCar.id, position: cleanPos }
            : ent
        );
      });

      const prevRaces = Array.isArray(prev?.races) ? [...prev.races] : [];
      const raceIdx = prevRaces.findIndex((r) => r.id === raceId);
      if (raceIdx >= 0) {
        prevRaces[raceIdx] = { ...prevRaces[raceIdx], position: cleanPos };
      } else if (cleanPos) {
        prevRaces.unshift({
          id: raceId,
          date: raceDate,
          circuit: circuitName,
          carId: activeCar.id,
          carLabel: activeCar.label,
          carClass: params.carClass || 'LMGT3',
          position: cleanPos,
          totalLaps: 0,
          totalStints: 0,
          drivers: [],
        });
      }

      return {
        ...(prev || {}),
        races: prevRaces,
        driverEntries: nextEntriesMap,
      };
    });
  };

  // Calculations: Fuel Ratio & Stint Autonomy
  const telemetry = useMemo(
    () => computeCarTelemetry(eventConfig, activeCar.carParams || DEFAULT_CAR_PARAMS),
    [eventConfig, activeCar]
  );

  const activePreSessions =
    stintMode === 'race'
      ? racePreSessions || buildClearedSessions().clearedPre
      : preSessions;
  const activeStintOverrides =
    stintMode === 'race'
      ? raceStintOverrides || buildClearedSessions().clearedOverrides
      : stintOverrides;

  // Build Schedule: Free Practice -> Qualy -> Dynamic Race Stints
  const schedule = useMemo(
    () =>
      computeCarSchedule({
        eventConfig,
        car: activeCar,
        stintMode,
        telemetry,
      }),
    [eventConfig, activeCar, stintMode, telemetry]
  );

  // Overview across all active cars (side-by-side timeline & pitstop coordination)
  const allCarsOverview = useMemo(() => {
    const carSummaries = carOrder
      .map((slotId) => {
        const car = cars[slotId];
        if (!car) return null;
        const carTelemetry = computeCarTelemetry(eventConfig, car.carParams || DEFAULT_CAR_PARAMS);
        const carSchedule = computeCarSchedule({
          eventConfig,
          car,
          stintMode,
          telemetry: carTelemetry,
        });
        const carRaceStints = carSchedule.filter((r) => r.type === 'race');
        const model =
          LMU_CARS.find((c) => c.id === car.carParams?.carId) ||
          LMU_CARS.find((c) => c.classId === car.carParams?.carClass) ||
          LMU_CARS[0];
        const classMeta =
          LMU_CAR_CLASSES.find((cls) => cls.id === model.classId) || LMU_CAR_CLASSES[0];
        const preset = CAR_SLOT_PRESETS[slotId] || CAR_SLOT_PRESETS['car-1'];
        return {
          id: slotId,
          car,
          preset,
          model,
          classMeta,
          telemetry: carTelemetry,
          schedule: carSchedule,
          raceStints: carRaceStints,
          totalLaps: carRaceStints.reduce((acc, r) => acc + r.laps, 0),
          pitCount: carRaceStints.filter((r) => !r.isLastStint).length,
        };
      })
      .filter(Boolean);

    // Chronological pitstop events across all cars
    const pitEvents = [];
    carSummaries.forEach((summary) => {
      summary.raceStints.forEach((stint) => {
        if (!stint.isLastStint) {
          pitEvents.push({
            carId: summary.id,
            carLabel: summary.car.label,
            preset: summary.preset,
            stintLabel: stint.label,
            driver: stint.driver,
            pitTimeMin: stint.endMin,
            stationarySec: stint.pitStationarySec,
            pitlaneLossSec: stint.pitlaneLossSec,
            totalSec: stint.pitDurationSec,
            mfdTargetLabel: stint.mfdTargetLabel,
            scenarioLabel:
              PIT_SCENARIOS.find((p) => p.id === stint.pitScenario)?.label || stint.pitScenario,
          });
        }
      });
    });
    pitEvents.sort((a, b) => a.pitTimeMin - b.pitTimeMin);

    // Flag pitstop overlaps (< 2.5 min between different cars)
    const pitEventsWithWarnings = pitEvents.map((ev, idx) => {
      const prev = idx > 0 ? pitEvents[idx - 1] : null;
      const next = idx < pitEvents.length - 1 ? pitEvents[idx + 1] : null;
      const closeToPrev =
        prev && prev.carId !== ev.carId && Math.abs(ev.pitTimeMin - prev.pitTimeMin) <= 2.5;
      const closeToNext =
        next && next.carId !== ev.carId && Math.abs(next.pitTimeMin - ev.pitTimeMin) <= 2.5;
      return {
        ...ev,
        hasPitOverlap: Boolean(closeToPrev || closeToNext),
      };
    });

    // Detect driver overlap across different cars at the same time
    const driverConflicts = [];
    for (let i = 0; i < carSummaries.length; i += 1) {
      for (let j = i + 1; j < carSummaries.length; j += 1) {
        const a = carSummaries[i];
        const b = carSummaries[j];
        a.raceStints.forEach((sa) => {
          if (!sa.driver || sa.driver === 'ND') return;
          b.raceStints.forEach((sb) => {
            if (sa.driver !== sb.driver) return;
            const overlapStart = Math.max(sa.startMin, sb.startMin);
            const overlapEnd = Math.min(sa.endMin, sb.endMin);
            if (overlapEnd - overlapStart > 0.5) {
              driverConflicts.push({
                driver: sa.driver,
                carA: a.car.label,
                stintA: sa.label,
                carB: b.car.label,
                stintB: sb.label,
                startMin: overlapStart,
                endMin: overlapEnd,
              });
            }
          });
        });
      }
    }

    return {
      carSummaries,
      pitEvents: pitEventsWithWarnings,
      driverConflicts,
    };
  }, [carOrder, cars, eventConfig, stintMode]);

  // Sequential physical tire tracking (#1, #2, #3...) individually across all tires
  const { enrichedSchedule, tireBankByCorner } = useMemo(() => {
    let globalTireNum = 1;
    const bank = { FL: [], FR: [], RL: [], RR: [] };
    const prevMounted = { FL: null, FR: null, RL: null, RR: null };
    const prevPlanIsWet = { FL: false, FR: false, RL: false, RR: false };
    const prevPlanMounted = { FL: null, FR: null, RL: null, RR: null };
    const planDryBank = { FL: [], FR: [], RL: [], RR: [] };
    const wearRates = params.tireWearPerLapPct || DEFAULT_CAR_PARAMS.tireWearPerLapPct;

    const enriched = schedule.map((row) => {
      if (row.type === 'fp') {
        return { ...row, startTireMeta: null, endTireMeta: null };
      }

      if (stintMode === 'planning') {
        const startTireMeta = {};
        const endTireMeta = {};
        TIRE_CORNERS.forEach(({ key }) => {
          const rawStart = row.tiresStart?.[key];
          const isHypercar = params.carClass === 'Hypercar';
          const mode =
            rawStart === 'wet'
              ? 'wet'
              : rawStart === 'keep'
                ? 'keep'
                : rawStart === 100 || rawStart === 'new' || rawStart === 'soft' || rawStart === 'hard'
                  ? 'new'
                  : 'used';
          const explicitCompound =
            rawStart === 'soft'
              ? 'soft'
              : rawStart === 'hard'
                ? 'hard'
                : isHypercar && (rawStart === 100 || rawStart === 'new')
                  ? 'hard'
                  : null;
          const isWet = mode === 'wet' || (mode === 'keep' && prevPlanIsWet[key]);
          prevPlanIsWet[key] = isWet;

          const wearPerLap = Math.max(0, Number(wearRates[key] ?? 1));
          const stintWear = (row.laps || 0) * wearPerLap;

          let startPct = 100;
          let endPct = 100;
          let tireId = '';
          let tireNum = null;
          let compound = explicitCompound;

          if (mode === 'wet') {
            startPct = 100;
            endPct = Math.max(0, Math.round(startPct - stintWear));
            prevPlanMounted[key] = { currentPct: endPct, isWet: true, compound: null, num: null, id: '' };
          } else if (mode === 'new') {
            const num = globalTireNum++;
            startPct = 100;
            endPct = Math.max(0, Math.round(startPct - stintWear));
            const tireObj = {
              isWet: false,
              compound,
              num,
              id: `#${num}`,
              currentPct: endPct,
              lastSource: row.label,
              hasRecordedWear: true,
            };
            bank[key].push(tireObj);
            planDryBank[key].push(tireObj);
            prevPlanMounted[key] = tireObj;
            tireNum = num;
            tireId = tireObj.id;
          } else if (mode === 'keep') {
            const prevObj = prevPlanMounted[key];
            startPct = prevObj ? prevObj.currentPct : 100;
            endPct = Math.max(0, Math.round(startPct - stintWear));
            compound = prevObj ? prevObj.compound || null : explicitCompound;
            if (prevObj) {
              prevObj.currentPct = endPct;
              prevObj.lastSource = row.label;
              tireNum = prevObj.num;
              tireId = prevObj.id;
            } else {
              const num = globalTireNum++;
              const tireObj = {
                isWet,
                num,
                id: isWet ? '' : `#${num}`,
                currentPct: endPct,
                lastSource: row.label,
                hasRecordedWear: !isWet,
              };
              if (!isWet) {
                bank[key].push(tireObj);
                planDryBank[key].push(tireObj);
              }
              prevPlanMounted[key] = tireObj;
              tireNum = num;
              tireId = tireObj.id;
            }
          } else {
            const bestUsed =
              planDryBank[key].length > 0
                ? planDryBank[key].reduce(
                  (best, t) => (t.currentPct > best.currentPct ? t : best),
                  planDryBank[key][0]
                )
                : null;
            startPct = bestUsed ? bestUsed.currentPct : 100;
            endPct = Math.max(0, Math.round(startPct - stintWear));
            if (bestUsed) {
              bestUsed.currentPct = endPct;
              bestUsed.lastSource = row.label;
              prevPlanMounted[key] = bestUsed;
              tireNum = bestUsed.num;
              tireId = bestUsed.id;
            } else {
              const num = globalTireNum++;
              const tireObj = {
                isWet: false,
                num,
                id: `#${num}`,
                currentPct: endPct,
                lastSource: row.label,
                hasRecordedWear: true,
              };
              bank[key].push(tireObj);
              planDryBank[key].push(tireObj);
              prevPlanMounted[key] = tireObj;
              tireNum = num;
              tireId = tireObj.id;
            }
          }

          startTireMeta[key] = {
            mode,
            isWet,
            compound,
            canKeep: true,
            tireNum,
            tireId,
            pct: startPct,
            sourceLabel: null,
          };
          endTireMeta[key] = {
            tireNum,
            tireId: isWet ? '💧' : tireId,
            pct: endPct,
            isWet,
          };
        });
        return { ...row, startTireMeta, endTireMeta };
      }

      const startTireMeta = {};
      const endTireMeta = {};

      TIRE_CORNERS.forEach(({ key }) => {
        const rawStart = row.tiresStart?.[key];
        const isHypercar = params.carClass === 'Hypercar';
        const canKeep = Boolean(prevMounted[key]);
        const isWet = rawStart === 'wet';
        const isKeep = rawStart === 'keep' && canKeep;
        const isNew =
          rawStart === 100 || rawStart === 'new' || rawStart === 'soft' || rawStart === 'hard';
        const newCompound =
          rawStart === 'soft'
            ? 'soft'
            : rawStart === 'hard'
              ? 'hard'
              : isHypercar && isNew
                ? 'hard'
                : null;

        if (isWet) {
          prevMounted[key] = {
            isWet: true,
            compound: null,
            num: null,
            id: '',
            currentPct: row.tiresEndEnabled
              ? Math.min(100, Math.max(0, Number(row.tiresEnd?.[key]) || 0))
              : null,
            lastSource: row.label,
            hasRecordedWear: Boolean(row.tiresEndEnabled),
          };
          startTireMeta[key] = {
            mode: 'wet',
            isWet: true,
            compound: null,
            canKeep,
            tireNum: null,
            tireId: '',
            pct: null,
            sourceLabel: null,
          };
          endTireMeta[key] = { tireNum: null, tireId: '💧' };
        } else if (isNew) {
          const num = globalTireNum++;
          const tire = {
            isWet: false,
            compound: newCompound,
            num,
            id: `#${num}`,
            currentPct: row.tiresEndEnabled
              ? Math.min(100, Math.max(0, Number(row.tiresEnd?.[key]) || 0))
              : null,
            lastSource: row.label,
            hasRecordedWear: Boolean(row.tiresEndEnabled),
          };
          bank[key].push(tire);
          prevMounted[key] = tire;
          startTireMeta[key] = {
            mode: 'new',
            isWet: false,
            compound: newCompound,
            canKeep,
            tireNum: num,
            tireId: `#${num}`,
            pct: 100,
            sourceLabel: null,
          };
          endTireMeta[key] = { tireNum: num, tireId: `#${num}` };
        } else if (isKeep) {
          const chosen = prevMounted[key];
          const startPct = chosen.hasRecordedWear ? chosen.currentPct : 'ND';
          const sourceLabel = chosen.lastSource;
          if (row.tiresEndEnabled) {
            chosen.currentPct = Math.min(100, Math.max(0, Number(row.tiresEnd?.[key]) || 0));
            chosen.lastSource = row.label;
            chosen.hasRecordedWear = true;
          }
          prevMounted[key] = chosen;
          startTireMeta[key] = {
            mode: 'keep',
            isWet: Boolean(chosen.isWet),
            compound: chosen.compound || null,
            canKeep,
            tireNum: chosen.num,
            tireId: chosen.id,
            pct: startPct,
            sourceLabel,
          };
          endTireMeta[key] = { tireNum: chosen.num, tireId: chosen.isWet ? '💧' : chosen.id };
        } else {
          const recorded = bank[key].filter((t) => t.hasRecordedWear);
          let chosen = null;
          if (recorded.length > 0) {
            chosen = recorded.reduce(
              (best, t) => (t.currentPct > best.currentPct ? t : best),
              recorded[0]
            );
          } else if (bank[key].length > 0) {
            chosen = bank[key][bank[key].length - 1];
          }

          if (chosen) {
            const startPct = chosen.hasRecordedWear ? chosen.currentPct : 'ND';
            const sourceLabel = chosen.lastSource;
            if (row.tiresEndEnabled) {
              chosen.currentPct = Math.min(100, Math.max(0, Number(row.tiresEnd?.[key]) || 0));
              chosen.lastSource = row.label;
              chosen.hasRecordedWear = true;
            }
            prevMounted[key] = chosen;
            startTireMeta[key] = {
              mode: 'used',
              canKeep,
              tireNum: chosen.num,
              tireId: chosen.id,
              pct: startPct,
              sourceLabel,
            };
            endTireMeta[key] = { tireNum: chosen.num, tireId: chosen.id };
          } else {
            startTireMeta[key] = {
              mode: 'used',
              canKeep,
              tireNum: null,
              tireId: '—',
              pct: 'ND',
              sourceLabel: null,
            };
            endTireMeta[key] = { tireNum: null, tireId: '—' };
          }
        }
      });

      return {
        ...row,
        startTireMeta,
        endTireMeta,
      };
    });

    return { enrichedSchedule: enriched, tireBankByCorner: bank };
  }, [schedule, stintMode, params.tireWearPerLapPct]);

  // Tire Reuse Analyzer: ranks physical tires (#1, #2...) by their latest remaining %
  const tireRecommendations = useMemo(() => {
    const result = {};

    TIRE_CORNERS.forEach(({ key, label }) => {
      const candidates = tireBankByCorner[key]
        .filter((t) => t.hasRecordedWear)
        .map((t) => ({
          id: `${key}-${t.id}`,
          tireId: t.id,
          sourceLabel: t.lastSource,
          pct: t.currentPct,
        }))
        .sort((a, b) => b.pct - a.pct);

      const best = candidates[0] || null;
      const secondBest = candidates[1] || null;

      result[key] = {
        key,
        label,
        best,
        secondBest,
        all: candidates,
      };
    });

    return result;
  }, [tireBankByCorner]);

  const canAssignDriver = (targetRowId, nextDriver) => {
    if (nextDriver === 'ND') return true;
    const nextSet = new Set(
      schedule
        .filter((s) => s.type !== 'fp')
        .map((s) => (s.id === targetRowId ? nextDriver : s.driver))
        .filter((d) => Boolean(d) && d !== 'ND')
    );
    return nextSet.size <= 6;
  };

  const notifyMaxDriversLimit = () => {
    setToast({
      message: 'Limite do simulador: máximo de 6 pilotos diferentes por sessão.',
      type: 'warning',
    });
  };

  const toggleCarLineupDriver = (driverName) => {
    const current = Array.isArray(activeCar.selectedDrivers) ? activeCar.selectedDrivers : [];
    if (current.includes(driverName)) {
      updateActiveCar((car) => ({
        ...car,
        selectedDrivers: current.filter((d) => d !== driverName),
      }));
    } else {
      if (current.length >= 6) {
        notifyMaxDriversLimit();
        return;
      }
      updateActiveCar((car) => ({
        ...car,
        selectedDrivers: [...current, driverName],
      }));
    }
  };

  const getSelectableDriversForRow = (currentDriver) => {
    const selected = Array.isArray(activeCar.selectedDrivers) ? activeCar.selectedDrivers : [];
    if (selected.length === 0) return DRIVERS;
    const list = [...selected];
    if (currentDriver && currentDriver !== 'ND' && !list.includes(currentDriver)) {
      list.push(currentDriver);
    }
    list.push('ND');
    return list;
  };

  const updatePreSession = (sessionKey, field, value) => {
    if (field === 'driver' && !canAssignDriver(sessionKey, value)) {
      notifyMaxDriversLimit();
      return;
    }
    const setter = stintMode === 'race' ? setRacePreSessions : setPreSessions;
    setter((prev) => {
      const base = prev || preSessions;
      return {
        ...base,
        [sessionKey]: {
          ...base[sessionKey],
          [field]: value,
        },
      };
    });
  };

  const updatePreSessionTire = (sessionKey, phase, corner, pct) => {
    const setter = stintMode === 'race' ? setRacePreSessions : setPreSessions;
    setter((prev) => {
      const base = prev || preSessions;
      const current = base[sessionKey];
      const existingPhase = current[phase] || current.tires || DEFAULT_FULL_TIRES;
      return {
        ...base,
        [sessionKey]: {
          ...current,
          [phase]: {
            ...existingPhase,
            [corner]: pct,
          },
        },
      };
    });
  };

  const updateRaceStint = (stintNum, field, value) => {
    if (field === 'driver' && !canAssignDriver(`stint_${stintNum}`, value)) {
      notifyMaxDriversLimit();
      return;
    }

    if (stintMode === 'race' && Boolean(completedItems[`stint_${stintNum}`])) {
      const oldRow = enrichedSchedule.find((r) => r.type === 'race' && r.stintNum === stintNum);
      if (oldRow) {
        if (field === 'lapsOverride') {
          const nextOverrides = {
            ...(activeStintOverrides || {}),
            [stintNum]: {
              ...(activeStintOverrides?.[stintNum] || {}),
              lapsOverride: value,
            },
          };
          const nextSched = computeCarSchedule({
            eventConfig,
            car: { ...activeCar, raceStintOverrides: nextOverrides },
            stintMode: 'race',
            telemetry,
          });
          const nextRow = nextSched.find((r) => r.type === 'race' && r.stintNum === stintNum);
          const lapsDelta = (nextRow?.laps || 0) - (oldRow.laps || 0);
          if (lapsDelta !== 0 && oldRow.driver && oldRow.driver !== 'ND') {
            applyRaceHistoryDelta({ driver: oldRow.driver, lapsDelta, stintsDelta: 0 });
          }
        } else if (field === 'driver' && value !== oldRow.driver) {
          if (oldRow.driver && oldRow.driver !== 'ND') {
            applyRaceHistoryDelta({
              driver: oldRow.driver,
              lapsDelta: -(oldRow.laps || 0),
              stintsDelta: -1,
            });
          }
          if (value && value !== 'ND') {
            applyRaceHistoryDelta({
              driver: value,
              lapsDelta: oldRow.laps || 0,
              stintsDelta: 1,
            });
          }
        }
      }
    }

    const setter = stintMode === 'race' ? setRaceStintOverrides : setStintOverrides;
    setter((prev) => {
      const base = prev || stintOverrides;
      const current = base[stintNum] || {
        driver: DRIVERS[(stintNum - 1) % Math.min(6, DRIVERS.length)],
        pitScenario: '4_tires_fuel',
        tiresStart: DEFAULT_FULL_TIRES,
        tiresEnd: { FL: 72, FR: 68, RL: 76, RR: 74 },
      };
      const nextState = {
        ...base,
        [stintNum]: {
          ...current,
          [field]: value,
        },
      };

      if (field === 'pitScenario') {
        const isKeepAll =
          value === 'driver_swap_only' || value === 'fuel_only' || value === 'swap_fuel';
        const isNew4Tires = value === '4_tires_fuel' || value === '4_tires_swap_fuel';

        if (isKeepAll || isNew4Tires) {
          const nextStintNum = stintNum + 1;
          const nextStintCurrent = base[nextStintNum] || {
            driver: DRIVERS[(nextStintNum - 1) % Math.min(6, DRIVERS.length)],
            pitScenario: '4_tires_fuel',
            tiresStart: DEFAULT_FULL_TIRES,
            tiresEnd: { FL: 72, FR: 68, RL: 76, RR: 74 },
            tiresEndEnabled: false,
          };
          nextState[nextStintNum] = {
            ...nextStintCurrent,
            tiresStart: isKeepAll
              ? { FL: 'keep', FR: 'keep', RL: 'keep', RR: 'keep' }
              : { ...DEFAULT_FULL_TIRES },
          };
        }
      }

      return nextState;
    });
  };

  const updateRaceStintTire = (stintNum, phase, corner, pct) => {
    const setter = stintMode === 'race' ? setRaceStintOverrides : setStintOverrides;
    setter((prev) => {
      const base = prev || stintOverrides;
      const current = base[stintNum] || {
        driver: DRIVERS[(stintNum - 1) % Math.min(6, DRIVERS.length)],
        pitScenario: '4_tires_fuel',
        tiresStart: DEFAULT_FULL_TIRES,
        tiresEnd: { FL: 72, FR: 68, RL: 76, RR: 74 },
      };
      const existingPhase =
        current[phase] ||
        (phase === 'tiresStart' ? DEFAULT_FULL_TIRES : current.tires || { FL: 72, FR: 68, RL: 76, RR: 74 });
      return {
        ...base,
        [stintNum]: {
          ...current,
          [phase]: {
            ...existingPhase,
            [corner]: pct,
          },
        },
      };
    });
  };

  const getBestUsedTireForCorner = (rowIndex, corner) => {
    const previousRows = schedule
      .slice(0, rowIndex)
      .filter((r) => r.type !== 'fp' && r.tiresEndEnabled);
    if (previousRows.length === 0) return null;

    let best = null;
    previousRows.forEach((prevRow) => {
      const pct = Math.min(100, Math.max(0, Number(prevRow.tiresEnd?.[corner]) || 0));
      if (!best || pct > best.pct) {
        best = { pct, sourceLabel: prevRow.label };
      }
    });
    return best;
  };

  const selectedCar = useMemo(() => {
    return (
      LMU_CARS.find((c) => c.id === params.carId) ||
      LMU_CARS.find((c) => c.classId === params.carClass) ||
      LMU_CARS[0]
    );
  }, [params.carId, params.carClass]);

  const selectedClassMeta = useMemo(() => {
    return (
      LMU_CAR_CLASSES.find((cls) => cls.id === selectedCar.classId) ||
      LMU_CAR_CLASSES[0]
    );
  }, [selectedCar]);

  const carsInSelectedClass = useMemo(() => {
    return LMU_CARS.filter((c) => c.classId === (params.carClass || selectedCar.classId));
  }, [params.carClass, selectedCar]);

  const selectedCircuit = useMemo(() => {
    return LMU_CIRCUITS.find((c) => c.id === params.circuitId) || LMU_CIRCUITS[3];
  }, [params.circuitId]);

  const goToMobilePage = (pageIdx) => {
    setMobilePage(pageIdx);
    if (mobilePagerRef.current) {
      mobilePagerRef.current.scrollTo({
        left: pageIdx * mobilePagerRef.current.clientWidth,
        behavior: 'auto',
      });
    }
    if (pageIdx === 0 || pageIdx === 1 || pageIdx === 3 || pageIdx === 4) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  useEffect(() => {
    if (mobilePage === 3 || mobilePage === 4) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [mobilePage]);

  const toggleMobilePage = (targetPage) => {
    if (mobilePage === targetPage) {
      const fallback = prevMobilePageRef.current !== targetPage ? prevMobilePageRef.current : 1;
      goToMobilePage(fallback);
    } else {
      prevMobilePageRef.current = mobilePage;
      goToMobilePage(targetPage);
    }
  };

  const goToMobileParamField = (fieldRef) => {
    prevMobilePageRef.current = mobilePage;
    goToMobilePage(0);
    setTimeout(() => {
      const el = fieldRef?.current;
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.focus();
      if (typeof el.showPicker === 'function') {
        try {
          el.showPicker();
        } catch {
          // Ignore if browser blocks programmatic showPicker
        }
      }
      if (typeof el.select === 'function' && el.type === 'number') {
        el.select();
      }
    }, 320);
  };

  const handleMobilePagerScroll = () => {
    const el = mobilePagerRef.current;
    if (!el || !el.clientWidth) return;
    const idx = Math.round(el.scrollLeft / el.clientWidth);
    if (idx !== mobilePage && idx >= 0 && idx <= 4) {
      setMobilePage(idx);
    }
  };

  useEffect(() => {
    const el = mobilePagerRef.current;
    if (!mobilePagerInitRef.current && el && el.clientWidth > 0) {
      mobilePagerInitRef.current = true;
      el.scrollLeft = el.clientWidth; // Open on center section (Stints)
    }
  }, []);

  const toggleStintCollapse = (rowId) => {
    setExpandedStintId((prev) => (prev === rowId ? null : rowId));
  };

  const toggleDesktopStintCollapse = (rowId) => {
    setDesktopExpandedStints((prev) => ({
      ...prev,
      [rowId]: !prev[rowId],
    }));
  };

  const handleGoToCalendar = () => {
    if (window.innerWidth < 1024) {
      prevMobilePageRef.current = mobilePage;
      setMobileNavSection('calendar');
      goToMobilePage(2);
      window.scrollTo({ top: 0, behavior: 'auto' });
    } else {
      setDesktopSidebarTab('calendar');
      desktopCalendarRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const openCalendarEventModal = (ev) => {
    if (!ev || ev.status === 'past') {
      showToast('Etapa já encerrada — não é possível registrar interesse.', 'warning');
      return;
    }
    setCalendarEventModal(ev);
    const availableDrivers = DRIVERS.filter((d) => d !== 'ND');
    const existingList = eventSignups[ev.id] || [];
    const defaultDriver = availableDrivers[0];
    const existingForDefault = existingList.find((item) => item.driver === defaultDriver);
    setSignupDriverDraft(defaultDriver);
    setSignupClassesDraft(
      existingForDefault?.classes?.length ? existingForDefault.classes : ['LMGT3']
    );
  };

  const toggleSignupClass = (classId) => {
    setSignupClassesDraft((prev) =>
      prev.includes(classId) ? prev.filter((c) => c !== classId) : [...prev, classId]
    );
  };

  const handleSaveEventSignup = (e) => {
    e.preventDefault();
    if (!calendarEventModal || !signupDriverDraft) return;
    if (signupClassesDraft.length === 0) {
      showToast('Selecione pelo menos uma categoria viável.', 'warning');
      return;
    }
    setEventSignups((prev) => {
      const list = prev[calendarEventModal.id] || [];
      const filtered = list.filter((item) => item.driver !== signupDriverDraft);
      return {
        ...prev,
        [calendarEventModal.id]: [
          ...filtered,
          { driver: signupDriverDraft, classes: signupClassesDraft },
        ],
      };
    });
    showToast(`${signupDriverDraft} pré-cadastrado em ${calendarEventModal.track}!`, 'success');
  };

  const handleRemoveEventSignup = (eventId, driverName) => {
    setEventSignups((prev) => ({
      ...prev,
      [eventId]: (prev[eventId] || []).filter((item) => item.driver !== driverName),
    }));
  };

  const handleConnectLiveRoom = (e) => {
    e.preventDefault();
    const cleaned = pinDraft
      .trim()
      .toUpperCase()
      .replace(/^PIN[\s:=-]*/i, '')
      .replace(/\s+/g, '');
    if (!cleaned) return;
    setRoomPin(cleaned);
    setPinDraft(cleaned);
    try {
      localStorage.setItem(ROOM_PIN_STORAGE_KEY, cleaned);
    } catch {
      // ignore
    }
    if (!isSupabaseConfigured) {
      setLiveRoomEnabled(false);
      setSyncStatus('local');
      setRoomModalOpen(false);
      showToast('Supabase não configurado (.env). Operando em Modo Local.', 'warning');
      return;
    }
    setLiveRoomEnabled(true);
    setRoomModalOpen(false);
    showToast(`Conectando à sala ${cleaned}...`, 'success');
  };

  const handleCopyWhatsApp = async (mode = 'summary') => {
    const formatDateBR = (isoDate) => {
      if (!isoDate || typeof isoDate !== 'string' || !isoDate.includes('-')) {
        return new Date().toLocaleDateString('pt-BR');
      }
      const [y, m, d] = isoDate.split('-');
      return `${d}/${m}/${y}`;
    };

    const raceDateLabel = formatDateBR(params.raceDate);
    const lines = [
      `🏁 *FTR PITWALL — ${activeCar.label}*`,
      `📅 *Data:* ${raceDateLabel} | 🛣️ ${selectedCircuit.name} • [${selectedClassMeta.label}] ${selectedCar.name}`,
      `⏱️ Início: ${params.sessionStart} | Duração: ${params.raceDurationStr} | Volta: ${params.lapTimeStr}`,
      telemetry.isElms
        ? `⛽ Autonomia: ${telemetry.maxStintLaps}v/stint (~${telemetry.maxStintMin.toFixed(0)}m) • ELMS`
        : `⛽ Autonomia: ${telemetry.maxStintLaps}v/stint (~${telemetry.maxStintMin.toFixed(0)}m) • Ratio ${telemetry.fuelRatio.toFixed(2)} L/%`,
      ``,
      mode === 'tires'
        ? `🛞 *PILOTOS & DESGASTE DE PNEUS:*`
        : mode === 'laps'
          ? `🔢 *STINTS POR VOLTA:*`
          : `📋 *CRONOGRAMA:*`,
    ];

    enrichedSchedule.forEach((row) => {
      const timeRange = `${formatMinutesToHHMM(row.startMin)}–${formatMinutesToHHMM(row.endMin)}`;
      if (row.type === 'fp' || row.type === 'qualy') {
        const tag = row.type === 'fp' ? 'FP' : 'Qualy';
        lines.push(`• *${tag}* (${timeRange}) ${row.driver} • ${row.laps}v`);
        return;
      }

      if (mode === 'laps') {
        lines.push(
          `• *S${row.stintNum}* (${timeRange}) *${row.driver}* • Volta *${row.startLap}* → *${row.endLap}* (${row.laps}v)`
        );
        return;
      }

      if (mode === 'tires') {
        const allNew = TIRE_CORNERS.every(({ key }) => row.startTireMeta?.[key]?.mode === 'new');
        const allKeep = TIRE_CORNERS.every(({ key }) => row.startTireMeta?.[key]?.mode === 'keep');
        const allWet = TIRE_CORNERS.every(({ key }) => row.startTireMeta?.[key]?.mode === 'wet');
        const startLabel = allNew
          ? 'NOVOS (100%)'
          : allKeep
            ? 'MANTER'
            : allWet
              ? 'CHUVA 💧'
              : TIRE_CORNERS.map(({ key }) => {
                const m = row.startTireMeta?.[key];
                if (!m) return `${key}:100%`;
                if (m.mode === 'wet') return `${key}:💧`;
                if (m.mode === 'new') return `${key}:NOVO`;
                return `${key}:${m.pct === 'ND' ? 'ND' : `${m.pct}%`}`;
              }).join(' ');

        const endLabel = row.tiresEndEnabled
          ? `Fim Real: ${row.tiresEnd.FL}/${row.tiresEnd.FR}/${row.tiresEnd.RL}/${row.tiresEnd.RR}%`
          : `Fim Est: ${TIRE_CORNERS.map(({ key }) => {
            const startPct =
              row.startTireMeta?.[key]?.mode === 'wet'
                ? 100
                : Number(row.startTireMeta?.[key]?.pct);
            const basePct = Number.isNaN(startPct) ? 100 : startPct;
            const est = Math.max(
              0,
              Math.round(basePct - row.laps * Number(params.tireWearPerLapPct?.[key] ?? 1))
            );
            return `${est}%`;
          }).join('/')}`;

        lines.push(
          `• *S${row.stintNum}* (${timeRange}) *${row.driver}* (${row.laps}v) | Início: ${startLabel} | ${endLabel}`
        );
        return;
      }

      const scenarioLabel = PIT_SCENARIOS.find((p) => p.id === row.pitScenario)?.label || '';
      const pitInfo = row.isLastStint
        ? ' | 🏁 Fim'
        : ` | Pit: ${row.mfdTargetLabel} (${scenarioLabel} • ${row.pitStationarySec}s)`;

      const usedOrWet = TIRE_CORNERS.map(({ key }) => {
        const m = row.startTireMeta?.[key];
        if (!m) return null;
        if (m.mode === 'wet') return `${key}:💧`;
        if (m.mode === 'used') return `${key}:${m.tireId}(${m.pct}%)`;
        return null;
      }).filter(Boolean);

      const tireTag = usedOrWet.length > 0 ? ` | 🛞 ${usedOrWet.join(' ')}` : '';
      const endTag = row.tiresEndEnabled
        ? ` | Fim: ${row.tiresEnd.FL}/${row.tiresEnd.FR}/${row.tiresEnd.RL}/${row.tiresEnd.RR}%`
        : '';

      lines.push(
        `• *S${row.stintNum}* (${timeRange}) *${row.driver}* • ${row.laps}v${pitInfo}${tireTag}${endTag}`
      );
    });

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      setWhatsAppExportModalOpen(false);
      showToast('Resumo copiado para o WhatsApp!', 'success');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(true);
      setWhatsAppExportModalOpen(false);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const raceStints = useMemo(() => schedule.filter((r) => r.type === 'race'), [schedule]);
  const raceStintCount = raceStints.length;
  const totalEstimatedLaps = raceStints.reduce((acc, r) => acc + r.laps, 0);

  // Driver Ranking strictly from Modo Corrida (never Modo Plano)
  const liveRaceRanking = useMemo(() => {
    const map = new Map();
    carOrder.forEach((cid) => {
      const car = cars[cid];
      if (!car || car.raceStintOverrides === null) return;
      const carTel = computeCarTelemetry(eventConfig, car.carParams || DEFAULT_CAR_PARAMS);
      const carSched = computeCarSchedule({
        eventConfig,
        car,
        stintMode: 'race',
        telemetry: carTel,
      });
      carSched
        .filter((r) => r.type === 'race' && r.driver && r.driver !== 'ND')
        .forEach((r) => {
          const prev = map.get(r.driver) || { driver: r.driver, laps: 0, stints: 0 };
          prev.laps += r.laps || 0;
          prev.stints += 1;
          map.set(r.driver, prev);
        });
    });
    return Array.from(map.values()).sort((a, b) => b.laps - a.laps || b.stints - a.stints);
  }, [carOrder, cars, eventConfig]);

  const savedRaceRanking = useMemo(() => {
    const totals = raceHistory?.driverTotals || {};
    const map = new Map();
    DRIVERS.filter((d) => d !== 'ND' && !d.startsWith('Convidado')).forEach((driver) => {
      const stats = totals[driver];
      map.set(driver, {
        driver,
        laps: Number(stats?.laps) || 0,
        stints: Number(stats?.stints) || 0,
      });
    });
    Object.entries(totals).forEach(([driver, stats]) => {
      if (!driver || driver === 'ND' || driver.startsWith('Convidado') || map.has(driver)) return;
      const laps = Number(stats?.laps) || 0;
      const stints = Number(stats?.stints) || 0;
      if (laps > 0 || stints > 0) {
        map.set(driver, { driver, laps, stints });
      }
    });
    return Array.from(map.values()).sort(
      (a, b) => b.laps - a.laps || b.stints - a.stints || a.driver.localeCompare(b.driver)
    );
  }, [raceHistory]);

  const clearRaceHistory = () => {
    setConfirmDialog({
      title: 'Limpar Histórico de Corridas',
      message: 'Deseja apagar todos os registros salvos no histórico de voltas e stints?',
      confirmLabel: 'Limpar Histórico',
      tone: 'red',
      onConfirm: () => {
        setRaceHistory({ driverTotals: {}, races: [] });
        showToast('Histórico de corridas limpo.', 'warning');
      },
    });
  };

  const fuelSaveInsights = useMemo(() => {
    const totalRaceSec = Math.max(60, parseDurationHHMMToMinutes(eventConfig.raceDurationStr) * 60);
    const lapTimeSec = Math.max(1, telemetry.lapTimeSec || 90);
    const tankL = Math.max(1, Number(params.tankCapacityL) || 90);
    const isMaximizerActive = Boolean(params.tankMaximizerActive);
    const fuelPerLapL = Math.max(0.1, Number(params.fuelPerLapL) || 3.5);
    const energyPerLapPct = Math.max(0.1, Number(params.virtualEnergyPerLapPct) || 3.5);
    const baseFuelPerLapL = isMaximizerActive
      ? Math.max(0.1, Number(params.baseFuelPerLapL) || fuelPerLapL)
      : fuelPerLapL;
    const baseEnergyPerLapPct = isMaximizerActive
      ? Math.max(0.1, Number(params.baseVirtualEnergyPerLapPct) || energyPerLapPct)
      : energyPerLapPct;

    const totalPitLossSec = raceStints
      .slice(0, Math.max(0, raceStints.length - 1))
      .reduce((acc, s) => acc + (s.pitDetails?.totalSec || 0), 0);

    const effectiveDrivingSec = Math.max(lapTimeSec, totalRaceSec - totalPitLossSec);
    const minRaceLaps = Math.max(1, Math.ceil(effectiveDrivingSec / lapTimeSec));
    const safeRaceLaps = minRaceLaps + 1;

    const elapsedBeforeLastMinLapSec = (minRaceLaps - 1) * lapTimeSec + totalPitLossSec;
    const raceClockAtLastLapSec = Math.max(0, Math.round(totalRaceSec - elapsedBeforeLastMinLapSec));
    const safetyLapRecommended = raceClockAtLastLapSec <= 20;

    const minTotalFuelL = Math.ceil(minRaceLaps * fuelPerLapL);
    const safeTotalFuelL = Math.ceil(safeRaceLaps * fuelPerLapL);
    const minTotalEnergyPct = telemetry.isElms ? 0 : Math.ceil(minRaceLaps * energyPerLapPct);
    const safeTotalEnergyPct = telemetry.isElms ? 0 : Math.ceil(safeRaceLaps * energyPerLapPct);

    const baseMaxByFuel = Math.floor(tankL / baseFuelPerLapL);
    const baseMaxByEnergy = telemetry.isElms ? baseMaxByFuel : Math.floor(100 / baseEnergyPerLapPct);
    const baseMaxStintLaps = Math.max(
      1,
      telemetry.isElms ? baseMaxByFuel : baseMaxByEnergy
    );

    const targetStintLaps = baseMaxStintLaps + 1;
    const targetFuelPerLapL = Math.min(
      baseFuelPerLapL,
      Math.max(0.1, Math.floor((tankL / targetStintLaps) * 100) / 100)
    );
    const targetEnergyPerLapPct = telemetry.isElms
      ? baseEnergyPerLapPct
      : Math.min(
        baseEnergyPerLapPct,
        Math.max(0.1, Math.floor((100 / targetStintLaps) * 100) / 100)
      );

    const stintsFlatOut = Math.max(1, Math.ceil(safeRaceLaps / baseMaxStintLaps));
    const stintsWithSave = Math.max(1, Math.ceil(safeRaceLaps / targetStintLaps));
    const savedStops = Math.max(0, stintsFlatOut - stintsWithSave);

    return {
      isMaximizerActive,
      baseFuelPerLapL,
      baseEnergyPerLapPct,
      minRaceLaps,
      safeRaceLaps,
      raceClockAtLastLapSec,
      safetyLapRecommended,
      minTotalFuelL,
      safeTotalFuelL,
      minTotalEnergyPct,
      safeTotalEnergyPct,
      targetStintLaps,
      targetFuelPerLapL,
      targetEnergyPerLapPct,
      savedStops,
    };
  }, [eventConfig.raceDurationStr, telemetry, params, raceStints]);

  const toggleTankMaximizer = (enableMaximizer) => {
    const nextState =
      typeof enableMaximizer === 'boolean' ? enableMaximizer : !fuelSaveInsights.isMaximizerActive;
    if (nextState === fuelSaveInsights.isMaximizerActive) return;

    if (nextState) {
      setParams((prev) => ({
        ...prev,
        tankMaximizerActive: true,
        baseFuelPerLapL: prev.fuelPerLapL,
        baseVirtualEnergyPerLapPct: prev.virtualEnergyPerLapPct,
        fuelPerLapL: fuelSaveInsights.targetFuelPerLapL,
        ...(telemetry.isElms
          ? {}
          : { virtualEnergyPerLapPct: fuelSaveInsights.targetEnergyPerLapPct }),
      }));
      showToast(
        `Modo Econômico: ${fuelSaveInsights.targetStintLaps}v/stint (${fuelSaveInsights.targetFuelPerLapL.toFixed(2)} L/v)`,
        'success'
      );
    } else {
      setParams((prev) => ({
        ...prev,
        tankMaximizerActive: false,
        fuelPerLapL: prev.baseFuelPerLapL ?? prev.fuelPerLapL,
        virtualEnergyPerLapPct: prev.baseVirtualEnergyPerLapPct ?? prev.virtualEnergyPerLapPct,
        baseFuelPerLapL: undefined,
        baseVirtualEnergyPerLapPct: undefined,
      }));
      showToast('Modo Agressivo restaurado', 'info');
    }
  };

  const raceDriverStats = useMemo(() => {
    const map = new Map();
    schedule
      .filter((r) => r.type === 'race' && r.driver && r.driver !== 'ND')
      .forEach((r) => {
        const prev = map.get(r.driver) || { driver: r.driver, laps: 0, durationMin: 0 };
        prev.laps += r.laps || 0;
        prev.durationMin += r.durationMin || 0;
        map.set(r.driver, prev);
      });
    return Array.from(map.values())
      .sort((a, b) => b.durationMin - a.durationMin || b.laps - a.laps)
      .slice(0, 6);
  }, [schedule]);

  const DRIVER_TIMELINE_PALETTE = [
    {
      pill: 'border-orange-400/50 bg-orange-500/20 text-orange-200',
      dot: 'bg-orange-400',
      block: 'border-orange-400/70 bg-gradient-to-b from-orange-500 to-orange-600 text-white shadow-[0_0_12px_rgba(249,115,22,0.25)]',
      dashed: 'border-orange-400/50 bg-orange-500/15 text-orange-200',
      leftBorder: 'border-l-orange-400 shadow-[inset_4px_0_14px_-4px_rgba(251,146,60,0.7)]',
    },
    {
      pill: 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200',
      dot: 'bg-cyan-400',
      block: 'border-cyan-400/70 bg-gradient-to-b from-cyan-500 to-cyan-600 text-slate-950 shadow-[0_0_12px_rgba(6,182,212,0.25)]',
      dashed: 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200',
      leftBorder: 'border-l-cyan-400 shadow-[inset_4px_0_14px_-4px_rgba(34,211,238,0.7)]',
    },
    {
      pill: 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200',
      dot: 'bg-emerald-400',
      block: 'border-emerald-400/70 bg-gradient-to-b from-emerald-500 to-emerald-600 text-slate-950 shadow-[0_0_12px_rgba(16,185,129,0.25)]',
      dashed: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200',
      leftBorder: 'border-l-emerald-400 shadow-[inset_4px_0_14px_-4px_rgba(52,211,153,0.7)]',
    },
    {
      pill: 'border-violet-400/50 bg-violet-500/20 text-violet-200',
      dot: 'bg-violet-400',
      block: 'border-violet-400/70 bg-gradient-to-b from-violet-500 to-violet-600 text-white shadow-[0_0_12px_rgba(139,92,246,0.25)]',
      dashed: 'border-violet-400/50 bg-violet-500/15 text-violet-200',
      leftBorder: 'border-l-violet-400 shadow-[inset_4px_0_14px_-4px_rgba(167,139,250,0.7)]',
    },
    {
      pill: 'border-rose-400/50 bg-rose-500/20 text-rose-200',
      dot: 'bg-rose-400',
      block: 'border-rose-400/70 bg-gradient-to-b from-rose-500 to-rose-600 text-white shadow-[0_0_12px_rgba(244,63,94,0.25)]',
      dashed: 'border-rose-400/50 bg-rose-500/15 text-rose-200',
      leftBorder: 'border-l-rose-400 shadow-[inset_4px_0_14px_-4px_rgba(251,113,133,0.7)]',
    },
    {
      pill: 'border-amber-400/50 bg-amber-500/20 text-amber-200',
      dot: 'bg-amber-400',
      block: 'border-amber-400/70 bg-gradient-to-b from-amber-400 to-amber-500 text-slate-950 shadow-[0_0_12px_rgba(245,158,11,0.25)]',
      dashed: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
      leftBorder: 'border-l-amber-400 shadow-[inset_4px_0_14px_-4px_rgba(251,191,36,0.7)]',
    },
  ];

  const driverColorMap = useMemo(() => {
    const map = {};
    raceDriverStats.forEach((d, idx) => {
      map[d.driver] = DRIVER_TIMELINE_PALETTE[idx % DRIVER_TIMELINE_PALETTE.length];
    });
    return map;
  }, [raceDriverStats]);

  const usedTiresCount = useMemo(() => {
    return (
      tireBankByCorner.FL.length +
      tireBankByCorner.FR.length +
      tireBankByCorner.RL.length +
      tireBankByCorner.RR.length
    );
  }, [tireBankByCorner]);

  const availableTiresNum = Math.max(0, Number(params.availableTires) || 0);
  const remainingTiresCount = availableTiresNum - usedTiresCount;

  const calendarEvents = useMemo(() => buildLmuWeekendCalendar(), []);
  const upcomingEvents = useMemo(
    () => calendarEvents.filter((e) => e.status !== 'past'),
    [calendarEvents]
  );
  const nextEvent = useMemo(
    () => calendarEvents.find((e) => e.status === 'next') || calendarEvents[calendarEvents.length - 1],
    [calendarEvents]
  );

  useEffect(() => {
    if (upcomingEvents.length <= 1) return;
    const timer = setInterval(() => {
      setHeaderEventIdx((prev) => (prev + 1) % upcomingEvents.length);
    }, 10000);
    return () => clearInterval(timer);
  }, [upcomingEvents.length]);

  const activeHeaderEvent =
    upcomingEvents.length > 0
      ? upcomingEvents[headerEventIdx % upcomingEvents.length]
      : nextEvent;
  const isImmediateNextHeaderEvent =
    activeHeaderEvent && nextEvent && activeHeaderEvent.id === nextEvent.id;

  useEffect(() => {
    if (isPinLocked) return;
    const containers = document.querySelectorAll('.calendar-events-scroll');
    containers.forEach((container) => {
      const target = container.querySelector('[data-next-event="true"]');
      if (target) {
        container.scrollTop = Math.max(0, target.offsetTop - container.offsetTop - 4);
      }
    });
  }, [isPinLocked, mobilePage, nextEvent?.id]);

  const calendarCard = (
    <div className="rounded-xl border border-slate-700/80 bg-gradient-to-b from-[#1e293b] to-[#0f172a]/90 p-4 shadow-xl">
      <div className="mb-3.5 flex items-center justify-between gap-2 border-b border-slate-700/70 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-500/40 bg-amber-500/15 shadow-[0_0_12px_rgba(234,179,8,0.2)]">
            <Calendar className="h-4 w-4 text-[#eab308]" />
          </div>
          <div>
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-white">
              Calendário LMU Q3/Q4 2026
            </h2>
            <p className="text-[10px] text-slate-400">
              Clique em uma etapa para pré-cadastrar pilotos
            </p>
          </div>
        </div>
        <span className="rounded-full border border-slate-600/80 bg-[#0f172a]/80 px-2.5 py-0.5 text-[10px] font-semibold text-slate-300">
          Sáb &amp; Dom
        </span>
      </div>

      {nextEvent && (() => {
        const nextSignups = eventSignups[nextEvent.id] || [];
        const nextFlag =
          LMU_CIRCUITS.find((c) => c.id === detectCircuitIdFromEvent(nextEvent))?.flag || '🏁';
        return (
          <button
            type="button"
            onClick={() => openCalendarEventModal(nextEvent)}
            title="Clique para pré-cadastrar piloto nesta etapa"
            className="mb-3.5 w-full text-left rounded-xl border border-amber-400/60 bg-gradient-to-br from-amber-500/20 via-[#1e293b] to-amber-600/10 p-3.5 shadow-[0_0_24px_rgba(234,179,8,0.16)] cursor-pointer transition-all hover:border-amber-400 hover:shadow-[0_0_28px_rgba(234,179,8,0.25)] active:scale-[0.99]"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/20 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#facc15]">
                <Sparkles className="h-3 w-3" />
                <span>Próximo Evento</span>
              </div>
              <div className="flex items-center gap-1.5">
                {nextSignups.length > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/50 px-2 py-0.5 font-mono text-[10px] font-bold text-[#4ade80]">
                    <Users className="h-2.5 w-2.5" />
                    {String(nextSignups.length).padStart(2, '0')}
                  </span>
                )}
                <span className="rounded-md bg-[#0f172a]/80 border border-amber-500/30 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-200">
                  {nextEvent.dates}
                </span>
              </div>
            </div>
            <div className="mt-2 flex items-center gap-2 text-base font-extrabold text-white">
              <span className="text-lg leading-none">{nextFlag}</span>
              <span className="truncate">{nextEvent.track}</span>
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-amber-200/90 truncate">
                {nextEvent.classes}
              </span>
              <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                Inscrever →
              </span>
            </div>
          </button>
        );
      })()}

      <div className="calendar-events-scroll max-h-[58dvh] lg:max-h-none space-y-2 overflow-y-auto lg:overflow-visible pr-1 lg:pr-0">
        {calendarEvents.map((ev) => {
          const signups = eventSignups[ev.id] || [];
          const evFlag =
            LMU_CIRCUITS.find((c) => c.id === detectCircuitIdFromEvent(ev))?.flag || '🏁';
          return (
            <button
              type="button"
              key={ev.id}
              data-next-event={ev.status === 'next' ? 'true' : undefined}
              disabled={ev.status === 'past'}
              onClick={() => openCalendarEventModal(ev)}
              title={
                ev.status === 'past'
                  ? 'Etapa já encerrada'
                  : 'Clique para pré-cadastrar piloto nesta etapa'
              }
              className={`w-full text-left flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs transition-all ${ev.status === 'next'
                ? 'bg-amber-500/15 border-amber-400/50 text-amber-100 font-semibold hover:bg-amber-500/25 shadow-[0_0_12px_rgba(234,179,8,0.1)] cursor-pointer'
                : ev.status === 'past'
                  ? 'border-slate-800/60 bg-[#0f172a]/30 text-slate-500 line-through opacity-55 cursor-not-allowed'
                  : 'border-slate-700/60 text-slate-200 bg-[#0f172a]/70 hover:border-slate-500/70 hover:bg-[#0f172a] cursor-pointer'
                }`}
            >
              <span className="flex items-center gap-2 truncate flex-1 min-w-0">
                <span className="shrink-0 text-base leading-none">{evFlag}</span>
                <span className="flex flex-col min-w-0">
                  <span className="flex items-center gap-1.5 truncate font-semibold">
                    <span className="truncate">{ev.track}</span>
                    {signups.length > 0 && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#4ade80]">
                        <Users className="h-2.5 w-2.5" />
                        {String(signups.length).padStart(2, '0')}
                      </span>
                    )}
                  </span>
                  {ev.classes && (
                    <span className="truncate text-[10px] font-normal text-slate-400">
                      {ev.classes}
                    </span>
                  )}
                </span>
              </span>
              <span className={`shrink-0 rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold ${ev.status === 'next'
                ? 'border-amber-400/40 bg-amber-500/20 text-amber-200'
                : 'border-slate-700/80 bg-[#1e293b]/80 text-slate-300'
                }`}>
                {ev.dates}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#334155]/70 pt-2.5 text-[10px]">
        <span className="text-slate-400">Atualização semanal:</span>
        <div className="flex items-center gap-2">
          <a
            href="https://www.lmuschedule.com/special-event/beginner"
            target="_blank"
            rel="noopener noreferrer"
            className="rounded border border-sky-500/35 bg-sky-500/10 px-2 py-0.5 font-semibold text-sky-300 hover:bg-sky-500/20 transition-colors"
          >
            Special Event / Beginner ↗
          </a>
          <a
            href="https://www.lmuschedule.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="rounded border border-[#334155] bg-[#0f172a] px-2 py-0.5 font-semibold text-slate-300 hover:text-white transition-colors"
          >
            LMU Schedule ↗
          </a>
        </div>
      </div>
    </div>
  );

  return (
    <NumericKeypadProvider>
      <div className="min-h-screen lg:h-screen lg:overflow-hidden bg-[#0f172a] text-slate-100 flex flex-col">
        {/* TOP BAR */}
        <header className="sticky top-0 z-40 shrink-0 border-b border-[#334155] bg-[#0f172a]/95 backdrop-blur-md">
          <div className="mx-auto flex w-full flex-wrap xl:flex-nowrap items-center justify-between gap-2 xl:gap-2.5 px-3 py-2.5 sm:px-4">
            <div className="flex w-full lg:w-auto items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <img
                  src="/ftr-logo.jpg"
                  alt="Faster Team Racing"
                  className="h-11 w-11 shrink-0 rounded-lg object-cover border border-amber-500/40 bg-black"
                />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-lg font-extrabold tracking-tight text-white sm:text-xl">
                      FTR <span className="text-[#eab308]">PITWALL</span>
                    </h1>
                  </div>
                  <p className="text-xs text-slate-400">Engenharia de Corrida</p>
                </div>
              </div>

              {/* Car Brand Logo + Flag (left col) | Class + Short Track (right col) on Mobile & < xl */}
              <button
                type="button"
                disabled={isPinLocked}
                onClick={() => goToMobileParamField(mobileCarTrackRef)}
                title="Escolher carro ou pista nos Parâmetros"
                className={`xl:hidden flex items-center justify-center gap-2 rounded-md border border-[#334155] bg-[#1e293b]/90 px-2.5 py-1 transition-colors ${isPinLocked
                  ? 'opacity-50 pointer-events-none'
                  : 'cursor-pointer hover:border-amber-500/50 active:scale-[0.98]'
                  }`}
              >
                <div className="flex flex-col items-center justify-center leading-none">
                  <ManufacturerLogo brand={selectedCar.brand} size={18} />
                  <span className="mt-1 text-[11px] leading-none">
                    {isPinLocked ? '🏁' : selectedCircuit.flag}
                  </span>
                </div>
                <div className="flex flex-col items-center justify-center text-center leading-none">
                  <span
                    className={`rounded border px-1 py-0.5 text-[8px] font-bold uppercase tracking-wider leading-none ${selectedClassMeta.badgeClass}`}
                  >
                    {isPinLocked ? '---' : selectedClassMeta.label}
                  </span>
                  <span className="mt-1 text-[8.5px] font-semibold text-slate-300 leading-none">
                    {isPinLocked ? '---' : selectedCircuit.shortName}
                  </span>
                </div>
              </button>
            </div>

            <div className={`hidden lg:flex flex-1 justify-center ${isPinLocked ? 'opacity-40 pointer-events-none' : ''}`}>
              <StintModeToggleSwitch mode={stintMode} onToggle={handleToggleStintMode} large />
            </div>

            <div
              className={`${mobilePage === 3 ||
                mobilePage === 4 ||
                (mobilePage === 2 && mobileNavSection === 'calendar')
                ? 'hidden sm:flex'
                : 'flex'
                } w-full sm:w-auto flex-wrap sm:flex-nowrap items-center justify-between sm:justify-start gap-1.5 shrink-0`}
            >
              {/* Unified Live Room (PIN) & Connection Status Trigger */}
              <div className="relative">
                <button
                  type="button"
                  aria-expanded={roomModalOpen}
                  aria-haspopup="dialog"
                  onClick={() => {
                    setPinDraft(roomPin);
                    setRoomModalOpen((prev) => !prev);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 sm:gap-2.5 rounded-xl border px-2.5 py-1 sm:px-4 sm:py-2 text-center transition-colors focus:outline-none focus:ring-2 focus:ring-amber-400/70 cursor-pointer ${syncStatus === 'live'
                    ? 'border-emerald-500/50 bg-[#0b1f17] text-[#22c55e] hover:bg-[#0f291e]'
                    : 'border-amber-500/50 bg-[#1a1608] text-amber-200 hover:bg-[#241e0a]'
                    }`}
                  title={
                    syncStatus === 'live'
                      ? `Conectado à sala ${roomPin} (${livePeersCount} conectado${livePeersCount === 1 ? '' : 's'}) — clique para configurar`
                      : 'Modo Local — clique para conectar à Sala Ao Vivo (PIN)'
                  }
                >
                  <span
                    className={`h-2 w-2 sm:h-2.5 sm:w-2.5 shrink-0 rounded-full ${syncStatus === 'live'
                      ? 'bg-[#22c55e] animate-pulse'
                      : 'bg-[#eab308]'
                      }`}
                  />
                  <span className="flex flex-col items-start leading-tight">
                    <span className="whitespace-nowrap text-[9px] sm:text-[11px] font-bold uppercase tracking-wider opacity-95">
                      {syncStatus === 'live'
                        ? `Ao Vivo (${String(livePeersCount).padStart(2, '0')})`
                        : 'Modo Local'}
                    </span>
                    <span className="font-mono text-[10px] sm:text-sm font-extrabold text-white">
                      {roomPin || 'Conectar'}
                    </span>
                  </span>
                </button>

                {roomModalOpen && (
                  <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:mt-2 sm:block sm:bg-transparent sm:p-0"
                    onClick={(e) => {
                      if (e.target === e.currentTarget) setRoomModalOpen(false);
                    }}
                  >
                    <div
                      role="dialog"
                      aria-label="Configurar Sala Ao Vivo"
                      className="w-full max-w-xs sm:w-80 rounded-2xl border border-[#334155] bg-[#0f172a] p-5 shadow-2xl"
                    >
                      <div className="mb-3 flex items-center justify-between">
                        <span className="text-sm font-bold uppercase tracking-wider text-slate-100">
                          Sala Ao Vivo (PIN)
                        </span>
                        <button
                          type="button"
                          aria-label="Fechar janela da sala"
                          onClick={() => setRoomModalOpen(false)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white focus:outline-none focus:ring-2 focus:ring-amber-400/70 cursor-pointer"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>

                      <form onSubmit={handleConnectLiveRoom} className="space-y-3">
                        <div>
                          <label
                            htmlFor="room-pin-input"
                            className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-300"
                          >
                            PIN da Equipe
                          </label>
                          <input
                            id="room-pin-input"
                            type="text"
                            value={pinDraft}
                            onChange={(e) => setPinDraft(e.target.value.toUpperCase())}
                            placeholder="Digite o PIN..."
                            className="w-full rounded-xl border border-[#334155] bg-[#1e293b] px-3 py-2.5 text-sm font-mono font-bold uppercase text-white focus:border-[#eab308] focus:outline-none focus:ring-2 focus:ring-amber-400/40"
                          />
                        </div>

                        {!isSupabaseConfigured && (
                          <p className="rounded-md border border-amber-500/30 bg-amber-500/10 p-2 text-[10px] leading-relaxed text-amber-200">
                            Variáveis <code className="font-mono">VITE_SUPABASE_URL</code> e{' '}
                            <code className="font-mono">VITE_SUPABASE_ANON_KEY</code> não detectadas.
                            Operando em <strong>Modo Local</strong> com fallback automático.
                          </p>
                        )}

                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="submit"
                            className="flex-1 rounded-xl bg-[#eab308] px-3.5 py-2.5 text-xs font-extrabold uppercase tracking-wider text-slate-950 hover:bg-amber-400 transition-colors focus:outline-none focus:ring-2 focus:ring-amber-300 cursor-pointer"
                          >
                            {liveRoomEnabled ? 'Atualizar Sala' : 'Conectar Sala'}
                          </button>
                          {liveRoomEnabled && (
                            <button
                              type="button"
                              onClick={() => {
                                setLiveRoomEnabled(false);
                                setRoomPin('');
                                setPinDraft('');
                                try {
                                  localStorage.removeItem(ROOM_PIN_STORAGE_KEY);
                                } catch {
                                  // ignore
                                }
                                setSyncStatus('local');
                                setRoomModalOpen(false);
                                showToast('Desconectado da sala. Informe o PIN para acessar.', 'warning');
                              }}
                              className="rounded-lg border border-[#334155] bg-[#1e293b] px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
                            >
                              Sair
                            </button>
                          )}
                        </div>
                      </form>
                    </div>
                  </div>
                )}
              </div>

              <div className={`inline-flex lg:hidden ${isPinLocked ? 'opacity-40 pointer-events-none' : ''}`}>
                <StintModeToggleSwitch mode={stintMode} onToggle={handleToggleStintMode} />
              </div>

              <button
                type="button"
                disabled={isPinLocked}
                onClick={() => setWhatsAppExportModalOpen(true)}
                className={`inline-flex lg:hidden items-center gap-1 whitespace-nowrap rounded-lg border px-2 py-1.5 sm:px-2.5 text-xs font-bold transition-all ${isPinLocked
                  ? 'border-[#25D366]/30 bg-[#25D366]/40 text-slate-950 opacity-40 pointer-events-none'
                  : copied
                    ? 'border-emerald-400 bg-emerald-500/20 text-[#22c55e] cursor-pointer'
                    : 'border-[#25D366]/70 bg-[#25D366] text-slate-950 hover:bg-[#22c35e] cursor-pointer'
                  }`}
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Copiado!</span>
                    <span className="sm:hidden">Copiado!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>WhatsApp</span>
                  </>
                )}
              </button>

              {/* Mobile-only 1-line race summary strip */}
              <div
                onClick={() => !isPinLocked && toggleMobilePage(0)}
                title={mobilePage === 0 ? 'Voltar para a tela anterior' : 'Ir para Parâmetros da Corrida'}
                className={`w-full sm:hidden flex items-center justify-between gap-0.5 rounded-lg border border-[#334155] bg-[#1e293b]/90 px-1.5 py-1.5 text-[9.5px] font-mono tabular-nums transition-colors ${isPinLocked
                  ? 'opacity-50 pointer-events-none'
                  : 'cursor-pointer hover:border-amber-500/50 active:scale-[0.99]'
                  }`}
              >
                <div className="flex flex-col items-center leading-tight">
                  <span className="text-[7px] font-sans uppercase text-slate-400">Stints</span>
                  <span className="font-bold text-white">{isPinLocked ? '--' : raceStintCount}</span>
                </div>
                <span className="text-slate-700">|</span>
                <div className="flex flex-col items-center leading-tight">
                  <span className="text-[7px] font-sans uppercase text-slate-400">Voltas</span>
                  <span className="font-bold text-[#22c55e]">{isPinLocked ? '--' : totalEstimatedLaps}</span>
                </div>
                <span className="text-slate-700">|</span>
                <div
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!isPinLocked) goToMobileParamField(mobileSessionStartRef);
                  }}
                  title="Ajustar horário da sessão"
                  className="flex flex-col items-center leading-tight rounded px-1 py-0.5 hover:bg-amber-500/15 active:scale-95"
                >
                  <span className="text-[7px] font-sans uppercase text-slate-400">Horário</span>
                  <span className="font-bold text-white">
                    {!isPinLocked && raceStints[0] ? formatMinutesToHHMM(raceStints[0].startMin) : '--:--'}→
                    {!isPinLocked && raceStints[raceStints.length - 1]
                      ? formatMinutesToHHMM(raceStints[raceStints.length - 1].endMin)
                      : '--:--'}
                  </span>
                </div>
                <span className="text-slate-700">|</span>
                <div className="flex flex-col items-center leading-tight">
                  <span className="text-[7px] font-sans uppercase text-slate-400">Pilotos</span>
                  <span className="font-bold text-[#eab308]">
                    {isPinLocked ? '--' : new Set(raceStints.map((s) => s.driver).filter((d) => d && d !== 'ND')).size}
                  </span>
                </div>
                <span className="text-slate-700">|</span>
                <div
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!isPinLocked) goToMobileParamField(mobileAvailableTiresRef);
                  }}
                  title="Ajustar pneus disponíveis"
                  className="flex flex-col items-center leading-tight rounded px-1 py-0.5 hover:bg-emerald-500/15 active:scale-95"
                >
                  <span className="text-[7px] font-sans uppercase text-slate-400">Pneus</span>
                  <span
                    className={`font-bold ${isPinLocked ? 'text-slate-500' : remainingTiresCount < 0 ? 'text-red-400' : 'text-[#22c55e]'
                      }`}
                  >
                    {isPinLocked ? '--/--' : `${usedTiresCount}/${availableTiresNum}`}
                  </span>
                </div>
                <span className="text-slate-700">|</span>
                <div className="flex flex-col items-center leading-tight">
                  <span className="text-[7px] font-sans uppercase text-slate-400">
                    {telemetry.isElms ? 'Regul.' : 'Ratio'}
                  </span>
                  <span className="font-bold text-amber-300">
                    {isPinLocked
                      ? '--'
                      : telemetry.isElms
                        ? 'ELMS'
                        : telemetry.fuelRatio.toFixed(2)}
                  </span>
                </div>
                <span className="text-slate-700">|</span>
                <div className="flex flex-col items-center leading-tight">
                  <span className="text-[7px] font-sans uppercase text-slate-400">Auton</span>
                  <span className="font-bold text-[#22c55e]">
                    {isPinLocked ? '--' : `${telemetry.maxStintLaps}v`}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* TEAM MULTI-CAR SELECTOR BAR (Mobile / Tablet only; Desktop uses compact bar above Pill) */}
          <div
            className={`border-t border-[#334155]/80 bg-[#0b1120]/90 ${mobilePage === 0 && mobileParamsOpen ? 'block lg:hidden' : 'hidden md:block lg:hidden'
              } ${isPinLocked ? 'opacity-40 pointer-events-none' : ''}`}
          >
            <div className="mx-auto flex w-full flex-wrap items-center gap-2 px-3 py-1.5 sm:px-4">
              {/* Grupo 1: Seletor de Carros */}
              <div className="flex flex-wrap items-center gap-1.5">
                {carOrder.map((slotId, idx) => {
                  const car = cars[slotId];
                  if (!car) return null;
                  const preset = CAR_SLOT_PRESETS[slotId] || CAR_SLOT_PRESETS['car-1'];
                  const carModel =
                    LMU_CARS.find((c) => c.id === car.carParams?.carId) ||
                    LMU_CARS.find((c) => c.classId === car.carParams?.carClass) ||
                    LMU_CARS[0];
                  const carClassMeta =
                    LMU_CAR_CLASSES.find((cls) => cls.id === carModel.classId) ||
                    LMU_CAR_CLASSES[0];
                  const isActive = slotId === activeCar.id;
                  return (
                    <div
                      key={slotId}
                      className={`group inline-flex items-center whitespace-nowrap rounded-lg border transition-all ${isActive
                        ? `${preset.ringClass} shadow-sm`
                        : 'border-[#334155] bg-[#1e293b]/70 text-slate-300 hover:border-slate-500 hover:text-white'
                        }`}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveCarId(slotId)}
                        className="inline-flex items-center gap-2 whitespace-nowrap px-2.5 py-1 text-left cursor-pointer"
                        title={`Selecionar Carro #${idx + 1}: ${car.label} (${carModel.name})`}
                      >
                        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${preset.dotClass}`} />
                        <ManufacturerLogo brand={carModel.brand} size={20} />
                        <span className="text-[11px] font-extrabold tracking-tight whitespace-nowrap">
                          {car.label || `Carro #${idx + 1}`}
                        </span>
                        <span
                          className={`rounded border px-1 py-0.2 text-[8px] font-bold uppercase tracking-wider whitespace-nowrap ${carClassMeta.badgeClass}`}
                        >
                          {carClassMeta.label}
                        </span>
                        <span className="hidden md:inline text-[10px] text-slate-400 whitespace-nowrap">
                          {carModel.name}
                        </span>
                      </button>
                      {carOrder.length > 1 && slotId !== 'car-1' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveCar(slotId);
                          }}
                          title={`Remover ${car.label}`}
                          className="mr-1 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-red-500/20 hover:text-red-300 cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  );
                })}

                {carOrder.length < 4 && (
                  <button
                    type="button"
                    onClick={handleAddCar}
                    className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-dashed border-[#334155] bg-[#0f172a]/70 px-2.5 py-1 text-[11px] font-bold text-slate-300 hover:border-amber-500/60 hover:text-amber-300 transition-colors cursor-pointer"
                    title="Adicionar mais um carro da equipe (máximo 4)"
                  >
                    <Plus className="h-3.5 w-3.5 shrink-0" />
                    <span>Adicionar Carro</span>
                  </button>
                )}
              </div>

              {/* Grupo 2: Visão Geral FTR removido */}
            </div>
          </div>
        </header>

        {/* MAIN WORKSPACE */}
        <div className="relative flex flex-1 flex-col lg:min-h-0 lg:overflow-hidden">
          {isPinLocked && (
            <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0f172a]/85 p-4 backdrop-blur-md">
              <div className="w-full max-w-sm rounded-2xl border border-amber-500/45 bg-[#1e293b] p-6 shadow-2xl">
                <div className="flex items-center gap-3 mb-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-500/40 bg-amber-500/15 text-[#eab308]">
                    <Radio className="h-5 w-5 animate-pulse" />
                  </div>
                  <div>
                    <h2 className="text-sm font-extrabold uppercase tracking-wider text-white">
                      Acesso ao Pitwall (PIN)
                    </h2>
                    <p className="text-xs text-slate-400">
                      Informe o PIN da equipe para visualizar e editar o planejamento.
                    </p>
                  </div>
                </div>

                <form onSubmit={handleConnectLiveRoom} className="space-y-3 mt-4">
                  <div>
                    <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      PIN da Equipe
                    </label>
                    <input
                      type="text"
                      value={pinDraft}
                      onChange={(e) => setPinDraft(e.target.value.toUpperCase())}
                      placeholder="Digite o PIN..."
                      autoFocus
                      className="w-full rounded-xl border border-[#334155] bg-[#0f172a] px-3 py-2.5 text-sm font-mono font-bold uppercase tracking-widest text-white focus:border-[#eab308] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full rounded-xl bg-[#eab308] px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer"
                  >
                    Entrar na Sala
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* MOBILE 2-PAGE VIEW (< lg, swipe disabled — use floating pill) */}
          <div
            ref={mobilePagerRef}
            className={`lg:hidden flex items-start flex-1 w-full overflow-x-hidden pb-24 md:pb-0 ${isPinLocked ? 'pointer-events-none select-none opacity-0' : ''
              }`}
            style={{ scrollbarWidth: 'none' }}
          >
            {/* PAGE 1 (LEFT - SWIPE RIGHT FROM CENTER): PARAMS */}
            <div className={`w-full shrink-0 snap-start px-4 py-4 space-y-4 ${mobilePage !== 0 ? 'max-h-[75dvh] overflow-hidden' : ''}`}>
              <div className="rounded-xl border border-[#334155] bg-[#1e293b] overflow-hidden">
                <div className="flex items-center justify-between gap-2 border-b border-[#334155] bg-slate-800/80 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Gauge className="h-4 w-4 text-[#eab308]" />
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                      Parâmetros da Corrida
                    </h2>
                  </div>
                  <button
                    type="button"
                    disabled={stintMode === 'race'}
                    onClick={handleReset}
                    title="Resetar Estratégia"
                    className={`inline-flex items-center gap-1 rounded-md border border-[#334155] bg-[#0f172a] px-2 py-1 text-[11px] font-semibold text-slate-300 ${stintMode === 'race'
                      ? 'opacity-40 pointer-events-none'
                      : 'hover:border-slate-500 hover:text-white cursor-pointer'
                      }`}
                  >
                    <RotateCcw className="h-3 w-3 text-slate-400" />
                    <span>Resetar</span>
                  </button>
                </div>
                <div
                  className={`p-4 space-y-4 transition-opacity ${stintMode === 'race' ? 'opacity-25 pointer-events-none select-none' : ''
                    }`}
                >
                  {/* Championship / Regulation Selector */}
                  <div className="rounded-lg border border-[#334155] bg-[#0f172a]/70 p-2.5">
                    <label className="mb-1.5 block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Campeonato / Regulamento
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {[
                        { id: 'WEC', label: 'WEC', sub: 'Fuel + Energia Virt.' },
                        { id: 'ELMS', label: 'ELMS', sub: 'Somente Fuel (L)' },
                      ].map((reg) => {
                        const active = (params.championship || 'WEC') === reg.id;
                        return (
                          <button
                            type="button"
                            key={reg.id}
                            onClick={() => handleParamChange('championship', reg.id)}
                            className={`rounded-md border px-2 py-1.5 text-left transition-colors cursor-pointer ${active
                              ? 'border-amber-500 bg-amber-500/20 text-amber-200'
                              : 'border-[#334155] bg-[#1e293b] text-slate-400 hover:text-slate-200'
                              }`}
                          >
                            <div className="text-xs font-extrabold leading-tight">{reg.label}</div>
                            <div className="text-[9px] opacity-80 leading-tight">{reg.sub}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Car & Class Selector */}
                  <div
                    ref={mobileCarTrackRef}
                    className="rounded-lg border border-[#334155] bg-[#0f172a]/70 p-3 space-y-2.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <ManufacturerLogo brand={selectedCar.brand} size={32} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${selectedClassMeta.badgeClass}`}
                          >
                            {selectedClassMeta.label}
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs font-bold leading-snug text-white">
                          {selectedCar.name}
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-[10px] font-semibold uppercase text-slate-400">
                        Identificação do Carro (Aba)
                      </label>
                      <div className="flex items-center gap-1.5">
                        <select
                          value={activeCar.label}
                          onChange={(e) => handleUpdateCarLabel(activeCar.id, e.target.value)}
                          className="flex-1 min-w-0 rounded-md border border-[#334155] bg-[#1e293b] px-2.5 py-1.5 text-xs font-bold text-slate-100 focus:border-[#eab308] focus:outline-none cursor-pointer"
                        >
                          {!STANDARD_CAR_NAMES.includes(activeCar.label) && activeCar.label && (
                            <option value={activeCar.label}>{activeCar.label}</option>
                          )}
                          {STANDARD_CAR_NAMES.map((carName) => (
                            <option key={carName} value={carName}>
                              {carName}
                            </option>
                          ))}
                        </select>
                        {carOrder.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setCloneModalOpen(true)}
                            title="Copiar estratégia deste carro para outro carro"
                            className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-1.5 text-[10px] font-bold text-amber-200 hover:bg-amber-500/20 cursor-pointer shrink-0"
                          >
                            <Copy className="h-3 w-3" />
                            <span>Copiar p/ outro</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div>
                      <button
                        type="button"
                        onClick={() => setCarLineupModalOpen(true)}
                        className="w-full flex items-center justify-between gap-2 rounded-md border border-[#334155] bg-[#1e293b] px-2.5 py-1.5 text-left hover:border-amber-500/60 transition-colors cursor-pointer"
                        title="Escolher quais pilotos correrão neste carro (filtra a lista nos stints)"
                      >
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-200">
                          <Users className="h-3.5 w-3.5 text-[#eab308]" />
                          <span>Pilotos do Carro</span>
                        </span>
                        <span className="font-mono text-[10px] font-semibold text-amber-300 truncate max-w-[55%]">
                          {activeCar.selectedDrivers?.length > 0
                            ? `${activeCar.selectedDrivers.length}/6 (${activeCar.selectedDrivers
                              .map((d) => d.split(' ')[0])
                              .join(', ')})`
                            : `Todos (${DRIVERS.length - 1})`}
                        </span>
                      </button>
                    </div>
                    <div className="grid grid-cols-[100px_1fr] gap-2">
                      <div>
                        <label className="mb-1 block text-[10px] font-semibold uppercase text-slate-400">
                          Categoria
                        </label>
                        <select
                          value={params.carClass || selectedCar.classId}
                          onChange={(e) => {
                            const nextClass = e.target.value;
                            const firstCar = LMU_CARS.find((c) => c.classId === nextClass);
                            setParams((prev) => ({
                              ...prev,
                              carClass: nextClass,
                              carId: firstCar ? firstCar.id : prev.carId,
                            }));
                          }}
                          className="w-full rounded-md border border-[#334155] bg-[#1e293b] px-2 py-1.5 text-xs font-semibold text-slate-100 focus:border-[#eab308] focus:outline-none"
                        >
                          {LMU_CAR_CLASSES.map((cls) => (
                            <option key={cls.id} value={cls.id}>
                              {cls.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] font-semibold uppercase text-slate-400">
                          Carro
                        </label>
                        <select
                          value={selectedCar.id}
                          onChange={(e) => handleParamChange('carId', e.target.value)}
                          className="w-full rounded-md border border-[#334155] bg-[#1e293b] px-2 py-1.5 text-xs font-medium text-slate-100 focus:border-[#eab308] focus:outline-none"
                        >
                          {carsInSelectedClass.map((car) => (
                            <option key={car.id} value={car.id}>
                              {car.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase text-slate-400">
                        <MapPin className="h-3 w-3 text-[#eab308]" />
                        Circuito
                      </label>
                      <button
                        type="button"
                        onClick={() => setCircuitModalOpen(true)}
                        className="w-full flex items-center justify-between gap-3 rounded-lg border border-[#334155] bg-[#1e293b] px-3 py-2 text-left cursor-pointer transition-colors hover:border-amber-500/60 hover:bg-[#1e293b]/90 active:scale-[0.99]"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                            <span className="text-lg leading-none">{selectedCircuit.flag}</span>
                            <span>{selectedCircuit.shortName}</span>
                          </div>
                          <div className="mt-0.5 text-[10px] text-slate-400">{selectedCircuit.country}</div>
                        </div>
                        <CircuitTrackSvg
                          svgPath={selectedCircuit.svgPath}
                          spin3d={true}
                          className="h-12 w-24 shrink-0 text-[#eab308]"
                        />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="col-span-2">
                      <label className="mb-1 flex items-center gap-1 text-[11px] font-medium text-slate-400">
                        <Calendar className="h-3 w-3 text-[#eab308]" />
                        Data da Corrida
                      </label>
                      <input
                        type="date"
                        value={params.raceDate || ''}
                        onClick={(e) => {
                          try {
                            e.currentTarget.showPicker?.();
                          } catch {
                            // ignore if unsupported
                          }
                        }}
                        onChange={(e) => handleParamChange('raceDate', e.target.value)}
                        className="w-full rounded-lg border border-[#334155] bg-[#0f172a] px-2.5 py-2 text-sm font-mono text-slate-100 focus:border-[#eab308] focus:outline-none cursor-pointer"
                      />
                    </div>
                    <div className="col-span-2 grid grid-cols-2 gap-5">
                      <div>
                        <label className="mb-1 flex items-center gap-1 text-[11px] font-medium text-slate-400">
                          <Clock className="h-3 w-3 text-[#eab308]" />
                          Início da Sessão
                        </label>
                        <SplitHourMinInput
                          firstRef={mobileSessionStartRef}
                          value={params.sessionStart}
                          maxHours={23}
                          minTotalMin={0}
                          onCommit={(val) => handleParamChange('sessionStart', val)}
                        />
                      </div>
                      <div>
                        <label className="mb-1 flex items-center gap-1 text-[11px] font-medium text-slate-400">
                          <Timer className="h-3 w-3 text-[#eab308]" />
                          Duração Corrida
                        </label>
                        <SplitHourMinInput
                          value={params.raceDurationStr}
                          maxHours={99}
                          minTotalMin={10}
                          onCommit={(val) => handleParamChange('raceDurationStr', val)}
                        />
                      </div>
                    </div>
                    <div className="col-span-2">
                      <label className="mb-1 flex items-center gap-1 text-[11px] font-medium text-slate-400">
                        <Gauge className="h-3 w-3 text-[#22c55e]" />
                        Tempo de Volta
                      </label>
                      <SplitLapTimeInput
                        value={params.lapTimeStr}
                        onCommit={(val) => handleParamChange('lapTimeStr', val)}
                      />
                    </div>
                    {telemetry.isElms && (
                      <div>
                        <label className="mb-1 flex items-center gap-1 text-[11px] font-medium text-slate-400">
                          <Fuel className="h-3 w-3 text-[#eab308]" />
                          Tanque (Litros)
                        </label>
                        <FreeNumericInput
                          min={1}
                          allowDecimal={false}
                          value={params.tankCapacityL}
                          onCommit={(val) => handleParamChange('tankCapacityL', val)}
                          className="w-full rounded-lg border border-[#334155] bg-[#0f172a] px-2.5 py-2 text-sm font-mono tabular-nums text-slate-100 focus:border-[#eab308] focus:outline-none"
                        />
                      </div>
                    )}
                    <div>
                      <label className="mb-1 flex items-center gap-1 text-[11px] font-medium text-slate-400">
                        <Fuel className="h-3 w-3 text-slate-400" />
                        Consumo (L/volta)
                      </label>
                      <FreeNumericInput
                        min={0.1}
                        allowDecimal={true}
                        value={params.fuelPerLapL}
                        onCommit={(val) => handleParamChange('fuelPerLapL', val)}
                        className="w-full rounded-lg border border-[#334155] bg-[#0f172a] px-2.5 py-2 text-sm font-mono tabular-nums text-slate-100 focus:border-[#eab308] focus:outline-none"
                      />
                    </div>
                    {!telemetry.isElms && (
                      <div>
                        <label className="mb-1 flex items-center gap-1 text-[11px] font-medium text-slate-400">
                          <Zap className="h-3 w-3 text-[#22c55e]" />
                          Energia Virt. (%/v)
                        </label>
                        <FreeNumericInput
                          min={0.1}
                          allowDecimal={true}
                          value={params.virtualEnergyPerLapPct}
                          onCommit={(val) => handleParamChange('virtualEnergyPerLapPct', val)}
                          className="w-full rounded-lg border border-[#334155] bg-[#0f172a] px-2.5 py-2 text-sm font-mono tabular-nums text-slate-100 focus:border-[#eab308] focus:outline-none"
                        />
                      </div>
                    )}
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-400">
                        Free Practice (min)
                      </label>
                      <FreeNumericInput
                        min={0}
                        allowDecimal={false}
                        value={params.fpDurationMin}
                        onCommit={(val) => handleParamChange('fpDurationMin', val)}
                        className="w-full rounded-lg border border-[#334155] bg-[#0f172a] px-2.5 py-2 text-sm font-mono tabular-nums text-slate-100 focus:border-[#eab308] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-400">
                        Qualy (min)
                      </label>
                      <FreeNumericInput
                        min={0}
                        allowDecimal={false}
                        value={params.qualyDurationMin}
                        onCommit={(val) => handleParamChange('qualyDurationMin', val)}
                        className="w-full rounded-lg border border-[#334155] bg-[#0f172a] px-2.5 py-2 text-sm font-mono tabular-nums text-slate-100 focus:border-[#eab308] focus:outline-none"
                      />
                    </div>
                    <div className="col-span-2 rounded-lg border border-[#334155] bg-[#0f172a]/50 p-2.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const laps = Math.max(1, Number(wearCalcLaps) || 10);
                            const nextVals = {};
                            TIRE_CORNERS.forEach(({ key }) => {
                              const rate = Number(params.tireWearPerLapPct?.[key] ?? 1);
                              nextVals[key] =
                                wearCalcMode === 'remaining'
                                  ? Math.max(0, Math.round((100 - laps * rate) * 10) / 10)
                                  : Math.min(100, Math.round(laps * rate * 10) / 10);
                            });
                            setWearCalcValues(nextVals);
                            setTireWearCalcOpen(true);
                          }}
                          title="Abrir calculadora de desgaste (Regra de 3)"
                          className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-300 hover:text-amber-300 transition-colors cursor-pointer"
                        >
                          <Disc className="h-3 w-3 text-[#eab308]" />
                          <span>Desgaste Estimado (%/volta)</span>
                          <span className="inline-flex items-center gap-0.5 rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-bold text-amber-300">
                            <Calculator className="h-2.5 w-2.5" />
                            Calculadora
                          </span>
                        </button>
                        <span className="font-mono text-[10px] text-slate-400">
                          Stint {telemetry.maxStintLaps}v
                        </span>
                      </div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {TIRE_CORNERS.map(({ key }) => {
                          const wear = Number(params.tireWearPerLapPct?.[key] ?? 1);
                          const estEnd = Math.max(0, Math.round(100 - telemetry.maxStintLaps * wear));
                          return (
                            <div key={`m-wear-${key}`} className="flex flex-col gap-1">
                              <label className="text-center font-mono text-[10px] font-bold text-slate-400">
                                {key}
                              </label>
                              <FreeNumericInput
                                min={0}
                                allowDecimal={true}
                                value={params.tireWearPerLapPct?.[key] ?? 0}
                                onCommit={(val) =>
                                  handleParamChange('tireWearPerLapPct', {
                                    ...DEFAULT_CAR_PARAMS.tireWearPerLapPct,
                                    ...(params.tireWearPerLapPct || {}),
                                    [key]: val,
                                  })
                                }
                                className="w-full rounded-md border border-[#334155] bg-[#0f172a] px-1.5 py-1.5 text-center text-xs font-mono tabular-nums text-slate-100 focus:border-[#eab308] focus:outline-none"
                              />
                              <span className={`text-center font-mono text-[9.5px] font-bold ${getTireTextColor(estEnd)}`}>
                                ~{estEnd}%
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                    <div className="col-span-2">
                      <label className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-400">
                        <span className="flex items-center gap-1">
                          <Disc className="h-3 w-3 text-[#22c55e]" />
                          Pneus Disponíveis
                        </span>
                        <span
                          className={`font-mono text-[10px] ${remainingTiresCount < 0 ? 'text-red-400 font-semibold' : 'text-slate-400'
                            }`}
                        >
                          Utilizados: {usedTiresCount} • Restantes: {remainingTiresCount}
                        </span>
                      </label>
                      <div className="flex items-center gap-2.5">
                        <FreeNumericInput
                          ref={mobileAvailableTiresRef}
                          min={0}
                          allowDecimal={false}
                          value={params.availableTires ?? 24}
                          onCommit={(val) => handleParamChange('availableTires', val)}
                          className="w-16 shrink-0 rounded-lg border border-[#334155] bg-[#0f172a] px-2 py-1.5 text-center text-sm font-mono font-bold tabular-nums text-slate-100 focus:border-[#eab308] focus:outline-none"
                        />
                        <div className="flex flex-1 flex-wrap items-center gap-1">
                          {Array.from({ length: Math.min(availableTiresNum, 48) }).map((_, idx) => (
                            <MiniPirelliTire key={`m-tire-${idx}`} size={15} />
                          ))}
                          {availableTiresNum > 48 && (
                            <span className="font-mono text-[10px] font-bold text-amber-300">
                              +{availableTiresNum - 48}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-[#334155] pt-3">
                    <div className="mb-2 flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-300">
                      <div className="flex items-center gap-1.5">
                        <Wrench className="h-3.5 w-3.5 text-[#eab308]" />
                        <span>Pitstop LMU (Dinâmico)</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPitInfoModalOpen(true)}
                        title="Informações de tempos de Pitstop LMU"
                        aria-label="Informações de tempos de Pitstop LMU"
                        className="flex h-5 w-5 items-center justify-center rounded-full border border-slate-500/70 bg-slate-800 text-[11px] font-bold text-slate-200 hover:border-[#eab308] hover:text-[#eab308] transition-colors cursor-pointer"
                      >
                        ?
                      </button>
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-slate-300 font-medium">Pitlane Loss (passagem)</span>
                        <div className="flex items-center gap-1">
                          <FreeNumericInput
                            min={0}
                            allowDecimal={false}
                            value={params.pitlaneLossSec ?? 30}
                            onCommit={(val) => handleParamChange('pitlaneLossSec', val)}
                            className="w-16 rounded-md border border-[#334155] bg-[#0f172a] px-2 py-1 text-right text-xs font-mono tabular-nums text-slate-100 focus:border-[#eab308] focus:outline-none"
                          />
                          <span className="text-xs text-slate-500">s</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* FUEL RATIO & AUTONOMY */}
              <div className="rounded-xl border border-amber-500/40 bg-gradient-to-br from-[#1e293b] to-[#0f172a] p-4 shadow-lg">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Zap className="h-4 w-4 text-[#eab308]" />
                    <h2 className="text-xs font-bold uppercase tracking-wider text-[#eab308]">
                      {telemetry.isElms ? 'Autonomia (ELMS)' : 'Fuel Ratio & Autonomia'}
                    </h2>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {!telemetry.isElms ? (
                    <div className="rounded-lg border border-[#334155] bg-[#0f172a]/80 p-3">
                      <div className="text-[11px] text-slate-400">Fuel Ratio</div>
                      <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-white">
                        {telemetry.fuelRatio.toFixed(2)}
                        <span className="ml-1 text-xs font-normal text-amber-400">L/%</span>
                      </div>
                      <div className="mt-0.5 text-[10px] text-slate-500">
                        {params.fuelPerLapL}L ÷ {params.virtualEnergyPerLapPct}%
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-lg border border-[#334155] bg-[#0f172a]/80 p-3">
                      <div className="text-[11px] text-slate-400">Tanque / Consumo</div>
                      <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-white">
                        {params.tankCapacityL}
                        <span className="ml-1 text-xs font-normal text-amber-400">L</span>
                      </div>
                      <div className="mt-0.5 text-[10px] text-slate-500">
                        {params.fuelPerLapL} L/volta
                      </div>
                    </div>
                  )}
                  <div className="rounded-lg border border-[#334155] bg-[#0f172a]/80 p-3">
                    <div className="text-[11px] text-slate-400">Autonomia Máx / Stint</div>
                    <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-[#22c55e]">
                      {telemetry.maxStintLaps}
                      <span className="ml-1 text-xs font-normal text-emerald-300">voltas</span>
                    </div>
                    <div className="mt-0.5 text-[10px] font-mono text-slate-400 tabular-nums">
                      ~{telemetry.maxStintMin.toFixed(1)} min / stint
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between text-[11px] text-slate-400 border-t border-[#334155]/70 pt-2.5">
                  <span>Tanque: {telemetry.maxLapsByFuel}v</span>
                  {!telemetry.isElms && (
                    <>
                      <span>•</span>
                      <span>Energia 100%: {telemetry.maxLapsByEnergy}v</span>
                    </>
                  )}
                  <span>•</span>
                  <span className="text-slate-200 font-semibold">{raceStintCount} stints</span>
                </div>

                <div className="mt-2.5 rounded-lg border border-[#334155] bg-[#0f172a]/75 p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums">
                    <div>
                      <span className="text-slate-400">Voltas: </span>
                      <span className="font-bold text-slate-200">{fuelSaveInsights.minRaceLaps}v</span>
                      <span className="text-slate-500"> / </span>
                      <span className="font-bold text-emerald-300">Safe {fuelSaveInsights.safeRaceLaps}v</span>
                    </div>
                    <div
                      className={`rounded px-1.5 py-0.5 font-bold ${fuelSaveInsights.safetyLapRecommended
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                        : 'bg-slate-800 text-slate-300 border border-[#334155]'
                        }`}
                      title="Tempo restante no relógio da corrida ao iniciar a última volta"
                    >
                      Relógio Últ. Volta: {fuelSaveInsights.raceClockAtLastLapSec}s
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums text-slate-400">
                    <span>
                      Total Safe: <strong className="text-slate-200">{fuelSaveInsights.safeTotalFuelL}L</strong>
                      {!telemetry.isElms && (
                        <> / <strong className="text-sky-300">{fuelSaveInsights.safeTotalEnergyPct}% VE</strong></>
                      )}
                    </span>
                    {fuelSaveInsights.savedStops > 0 && (
                      <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-bold text-emerald-300 border border-emerald-500/30">
                        -{fuelSaveInsights.savedStops} pit
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* PAGE 2 (CENTER - DEFAULT): STINTS */}
            <div className={`w-full shrink-0 snap-start px-4 py-4 ${mobilePage !== 1 ? 'max-h-[75dvh] overflow-hidden' : ''}`}>
              <div className="rounded-xl border border-[#334155] bg-[#1e293b]">
                <div className="flex flex-col gap-2 rounded-t-xl border-b border-[#334155] bg-slate-800/80 px-3 py-2.5">
                  {raceDriverStats.length > 0 && (
                    <div className="grid grid-cols-3 gap-1.5">
                      {raceDriverStats.map((d) => {
                        const hrs = Math.floor(d.durationMin / 60);
                        const mins = Math.round(d.durationMin % 60);
                        const timeStr = hrs > 0 ? `${hrs}h${String(mins).padStart(2, '0')}` : `${mins}m`;
                        const firstName = d.driver.split(' ')[0];
                        const drvPal = driverColorMap[d.driver];
                        return (
                          <div
                            key={`m-drv-${d.driver}`}
                            className="flex items-center gap-1.5 rounded-md border border-[#334155] bg-[#0f172a]/90 px-1.5 py-1 min-w-0"
                          >
                            <span
                              className={`h-4 w-1 shrink-0 rounded-full ${drvPal ? drvPal.dot : 'bg-amber-400'}`}
                            />
                            <DriverAvatar90s driver={d.driver} size={20} />
                            <div className="flex flex-col leading-none min-w-0">
                              <span className="truncate text-[9px] font-bold text-slate-100">{firstName}</span>
                              <span className="truncate font-mono text-[8.5px] text-amber-300 tabular-nums">
                                {d.laps}v • {timeStr}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Mobile Compact Race Timeline Bar */}
                  {raceStints.length > 0 && (() => {
                    const totalMin = Math.max(
                      1,
                      raceStints.reduce((acc, r) => acc + (r.durationMin || 1), 0)
                    );
                    const activeRaceRow =
                      stintMode === 'race'
                        ? raceStints.find((r) => !completedItems[r.id]) || raceStints[raceStints.length - 1]
                        : null;
                    return (
                      <div className="w-full rounded-lg border border-slate-700/80 bg-[#0b1220] p-1 shadow-inner">
                        <div className="flex w-full items-center gap-[3px]">
                          {raceStints.map((stint) => {
                            const widthPct = Math.max(4, ((stint.durationMin || 1) / totalMin) * 100);
                            const pal = driverColorMap[stint.driver] || DRIVER_TIMELINE_PALETTE[0];
                            const isDone = stintMode === 'race' && Boolean(completedItems[stint.id]);
                            const isCurrent = activeRaceRow && activeRaceRow.id === stint.id;
                            const isFuture = stintMode === 'race' && !isDone && !isCurrent;
                            return (
                              <button
                                key={`mob-tl-${stint.id}`}
                                type="button"
                                onClick={() => toggleStintCollapse(stint.id)}
                                style={{ width: `${widthPct}%` }}
                                title={`${stint.label} — ${stint.driver} (${stint.laps}v)`}
                                className={`h-3 rounded-[4px] border transition-all active:scale-95 cursor-pointer ${
                                  isFuture ? `border-dashed ${pal.dashed}` : pal.block
                                } ${isCurrent ? 'ring-1 ring-white/80' : ''}`}
                              />
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}
                </div>

                <div className="space-y-2.5 p-2.5 bg-[#0f172a]/70">
                  {enrichedSchedule.filter((r) => r.type !== 'fp').map((row) => {
                    const isCollapsed = expandedStintId !== row.id;
                    const nextStintLabel = `Stint ${String((row.stintNum || 0) + 1).padStart(2, '0')}`;
                    const isStintDone = stintMode === 'race' && Boolean(completedItems[row.id]);
                    const isPitDone = stintMode === 'race' && Boolean(completedItems[`pit_${row.stintNum}`]);
                    const driverPal = row.type === 'race' ? driverColorMap[row.driver] : null;
                    const cardColorClass =
                      stintMode === 'planning'
                        ? row.type === 'fp'
                          ? 'border-sky-500/35 border-l-sky-400 bg-gradient-to-br from-sky-950/55 via-[#1e293b] to-[#172033]'
                          : row.type === 'qualy'
                            ? 'border-indigo-500/45 border-l-indigo-400 bg-gradient-to-br from-indigo-950/55 via-[#1e293b] to-[#172033]'
                            : `border-cyan-500/40 ${driverPal ? driverPal.leftBorder : 'border-l-cyan-400'} bg-gradient-to-br from-cyan-950/45 via-[#1e293b] to-[#172033]`
                        : row.type === 'fp'
                          ? 'border-sky-500/35 border-l-sky-400 bg-gradient-to-br from-sky-950/60 via-[#1e293b] to-[#172033]'
                          : row.type === 'qualy'
                            ? 'border-amber-500/45 border-l-[#eab308] bg-gradient-to-br from-amber-950/50 via-[#1e293b] to-[#172033]'
                            : `border-emerald-500/45 ${driverPal ? driverPal.leftBorder : 'border-l-[#22c55e]'} bg-gradient-to-br from-emerald-950/50 via-[#1e293b] to-[#172033]`;
                    const labelBadgeClass =
                      stintMode === 'planning'
                        ? row.type === 'fp'
                          ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                          : row.type === 'qualy'
                            ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40'
                            : 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                        : row.type === 'fp'
                          ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                          : row.type === 'qualy'
                            ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                            : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
                    return (
                      <React.Fragment key={`m-page-${row.id}`}>
                        {row.type === 'fp' ? (
                          <div className={`flex items-center justify-between gap-2 rounded-lg border border-l-4 px-3.5 py-1.5 text-[10px] ${cardColorClass}`}>
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="inline-block w-6 shrink-0" aria-hidden="true" />
                              <span className="inline-flex h-2.5 w-2.5 shrink-0 rounded-full bg-sky-400" />
                              <span className={`rounded border px-2 py-0.5 text-xs font-extrabold tracking-wide whitespace-nowrap ${labelBadgeClass}`}>
                                {row.label}
                              </span>
                            </div>
                            <span className="font-mono tabular-nums text-slate-300 shrink-0">
                              {formatMinutesToHHMM(row.startMin)}-{formatMinutesToHHMM(row.endMin)} • {Math.round(row.durationMin)}m ({row.laps}v)
                            </span>
                          </div>
                        ) : (
                          <div
                            onClick={(e) => {
                              if (e.target.closest('input, select, button')) return;
                              toggleStintCollapse(row.id);
                            }}
                            style={isStintDone ? CHECKERED_BG_STYLE : undefined}
                            className={`flex items-stretch overflow-hidden rounded-xl border border-l-4 shadow-md transition-all cursor-pointer ${cardColorClass} ${isStintDone ? 'opacity-85' : ''}`}
                          >
                            <div className="flex-1 min-w-0 p-2.5 space-y-3">
                              {isCollapsed ? (
                                <div className="flex items-center justify-between gap-2">
                                  {/* Left: Avatar + Flags */}
                                  <div className="flex items-center gap-2 min-w-0">
                                    {row.type !== 'fp' && (
                                      <div className="relative inline-flex shrink-0 mr-1 mb-1">
                                        <DriverAvatar90s driver={row.driver} size={44} />
                                        {row.driver && row.driver !== 'ND' && (
                                          <span className="pointer-events-none absolute -top-1 -right-2 flex flex-col items-center gap-0.5 rounded bg-[#0f172a]/90 p-0.5 border border-slate-700/80 shadow">
                                            <span className="text-[9px] leading-none">🇧🇷</span>
                                            {DRIVER_STATE_MAP[row.driver] && (
                                              <BrazilStateFlagSvg
                                                stateCode={DRIVER_STATE_MAP[row.driver].code}
                                                width={14}
                                                height={9}
                                              />
                                            )}
                                          </span>
                                        )}
                                        {getDriverTla(row.driver) && (
                                          <span className="pointer-events-none absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded-[3px] border border-amber-400/55 bg-[#09101c]/95 px-1.5 py-[1px] font-mono text-[8.5px] font-black leading-none tracking-[0.14em] text-[#facc15] shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                                            {getDriverTla(row.driver)}
                                          </span>
                                        )}
                                      </div>
                                    )}
                                    <div className="min-w-0 space-y-1">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className={`inline-block rounded-md border px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide whitespace-nowrap ${labelBadgeClass}`}>
                                          {row.label}
                                        </span>
                                        {stintMode === 'planning' && row.type === 'race' && row.saveLaps > 0 && (
                                          <span
                                            className={`inline-flex items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[10px] font-extrabold whitespace-nowrap ${row.saveLaps === 2
                                                ? 'border-amber-400/60 bg-amber-500/20 text-amber-300'
                                                : 'border-emerald-400/60 bg-emerald-500/20 text-emerald-300'
                                              }`}
                                          >
                                            🌿 +{row.saveLaps}v
                                          </span>
                                        )}
                                      </div>
                                      <div className="flex items-center gap-1.5 min-w-0">
                                        <span
                                          className={`inline-flex h-2 w-2 shrink-0 rounded-full ${row.type === 'fp'
                                            ? 'bg-sky-400'
                                            : row.type === 'qualy'
                                              ? 'bg-[#eab308]'
                                              : 'bg-[#22c55e]'
                                            }`}
                                        />
                                        <span className="truncate text-[13px] font-extrabold text-amber-300">
                                          {row.driver}
                                        </span>
                                      </div>
                                      <div className="flex items-center gap-1.5 font-mono tabular-nums text-[10.5px] whitespace-nowrap">
                                        <span className="font-bold text-white whitespace-nowrap">
                                          {formatMinutesToHHMM(row.startMin)} → {formatMinutesToHHMM(row.endMin)}
                                        </span>
                                        <span className="inline-flex items-center gap-1 rounded border border-slate-700/80 bg-[#0f172a]/80 px-1.5 py-0.5 text-[10px] text-slate-300 whitespace-nowrap">
                                          <Clock className="h-2.5 w-2.5 shrink-0 text-slate-400" />
                                          {row.durationMin.toFixed(1)} min
                                        </span>
                                      </div>
                                    </div>
                                  </div>

                                  {/* Right: Compact Laps Box */}
                                  <div className="shrink-0 rounded-xl border border-[#334155] bg-[#0f172a]/85 px-2 py-1.5 text-center font-mono tabular-nums">
                                    <div className="inline-flex items-center justify-center gap-1 text-sm font-extrabold text-white whitespace-nowrap">
                                      {row.type === 'race' && (
                                        <svg viewBox="0 0 18 14" className="h-2.5 w-3 shrink-0 rounded-[2px] border border-slate-500/70" aria-hidden="true">
                                          <rect x="0" y="0" width="4.5" height="4.66" fill="#fff" />
                                          <rect x="4.5" y="0" width="4.5" height="4.66" fill="#0f172a" />
                                          <rect x="9" y="0" width="4.5" height="4.66" fill="#fff" />
                                          <rect x="13.5" y="0" width="4.5" height="4.66" fill="#0f172a" />
                                          <rect x="0" y="4.66" width="4.5" height="4.66" fill="#0f172a" />
                                          <rect x="4.5" y="4.66" width="4.5" height="4.66" fill="#fff" />
                                          <rect x="9" y="4.66" width="4.5" height="4.66" fill="#0f172a" />
                                          <rect x="13.5" y="4.66" width="4.5" height="4.66" fill="#fff" />
                                          <rect x="0" y="9.32" width="4.5" height="4.68" fill="#fff" />
                                          <rect x="4.5" y="9.32" width="4.5" height="4.68" fill="#0f172a" />
                                          <rect x="9" y="9.32" width="4.5" height="4.68" fill="#fff" />
                                          <rect x="13.5" y="9.32" width="4.5" height="4.68" fill="#0f172a" />
                                        </svg>
                                      )}
                                      <span>{row.laps}v</span>
                                    </div>
                                    {row.type === 'race' && row.startLap !== undefined && (
                                      <div className="mt-0.5 text-[9.5px] text-slate-300 whitespace-nowrap">
                                        Voltas <span className="font-bold text-amber-300">{row.startLap}–{row.endLap}</span>
                                      </div>
                                    )}
                                    <div className="mx-auto mt-1 h-1 w-9 rounded-full bg-slate-500/60" />
                                  </div>
                                </div>
                              ) : (
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    {row.type !== 'fp' && (
                                      <button
                                        type="button"
                                        onClick={() => toggleStintCollapse(row.id)}
                                        title={isCollapsed ? 'Expandir stint' : 'Minimizar stint'}
                                        className="relative inline-flex shrink-0 items-center justify-center rounded-md transition-transform active:scale-95 cursor-pointer mr-0.5"
                                      >
                                        <DriverAvatar90s driver={row.driver} size={44} />
                                        {row.driver && row.driver !== 'ND' && (
                                          <span className="pointer-events-none absolute -top-1 -right-2 flex flex-col items-center gap-0.5 rounded bg-[#0f172a]/90 p-0.5 border border-slate-700/80 shadow">
                                            <span className="text-[9px] leading-none">🇧🇷</span>
                                            {DRIVER_STATE_MAP[row.driver] && (
                                              <BrazilStateFlagSvg
                                                stateCode={DRIVER_STATE_MAP[row.driver].code}
                                                width={14}
                                                height={9}
                                              />
                                            )}
                                          </span>
                                        )}
                                      </button>
                                    )}
                                    <span
                                      className={`inline-flex h-2.5 w-2.5 shrink-0 rounded-full ${row.type === 'fp'
                                        ? 'bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.7)]'
                                        : row.type === 'qualy'
                                          ? 'bg-[#eab308] shadow-[0_0_8px_rgba(234,179,8,0.7)]'
                                          : 'bg-[#22c55e] shadow-[0_0_8px_rgba(34,197,94,0.7)]'
                                        }`}
                                    />
                                    <div className="min-w-0">
                                      <span className={`inline-block rounded-md border px-2 py-0.5 text-xs font-extrabold uppercase tracking-wide ${labelBadgeClass}`}>
                                        {row.label}
                                      </span>
                                    </div>
                                  </div>
                                  <div className="text-right font-mono tabular-nums shrink-0">
                                    <div className="text-sm font-extrabold text-white tracking-tight">
                                      {formatMinutesToHHMM(row.startMin)} → {formatMinutesToHHMM(row.endMin)}
                                    </div>
                                    <div className="mt-0.5 inline-flex items-center justify-end gap-1.5 text-[11px] text-slate-300">
                                      <Clock className="h-3 w-3 shrink-0 text-[#eab308]" />
                                      <span>{row.durationMin.toFixed(1)} min</span>
                                      <span className="text-slate-500">•</span>
                                      <span className="font-bold text-white">{row.laps}v</span>
                                      {row.type === 'race' && row.startLap !== undefined && (
                                        <span className="inline-flex items-center gap-1 font-extrabold text-amber-300">
                                          <svg viewBox="0 0 18 14" className="h-2.5 w-3 shrink-0 rounded-[2px] border border-slate-500/70" aria-hidden="true">
                                            <rect x="0" y="0" width="4.5" height="4.66" fill="#fff" />
                                            <rect x="4.5" y="0" width="4.5" height="4.66" fill="#0f172a" />
                                            <rect x="9" y="0" width="4.5" height="4.66" fill="#fff" />
                                            <rect x="13.5" y="0" width="4.5" height="4.66" fill="#0f172a" />
                                            <rect x="0" y="4.66" width="4.5" height="4.66" fill="#0f172a" />
                                            <rect x="4.5" y="4.66" width="4.5" height="4.66" fill="#fff" />
                                            <rect x="9" y="4.66" width="4.5" height="4.66" fill="#0f172a" />
                                            <rect x="13.5" y="4.66" width="4.5" height="4.66" fill="#fff" />
                                            <rect x="0" y="9.32" width="4.5" height="4.68" fill="#fff" />
                                            <rect x="4.5" y="9.32" width="4.5" height="4.68" fill="#0f172a" />
                                            <rect x="9" y="9.32" width="4.5" height="4.68" fill="#fff" />
                                            <rect x="13.5" y="9.32" width="4.5" height="4.68" fill="#0f172a" />
                                          </svg>
                                          <span>V{row.startLap}–{row.endLap}</span>
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              )}

                              {!isCollapsed && row.type !== 'fp' && (
                                <>
                                  <div className="flex items-center gap-3">
                                    <div className="flex-1 min-w-0">
                                      <label className="mb-1 block text-[10px] font-semibold uppercase text-slate-400">
                                        Piloto
                                      </label>
                                      <select
                                        value={row.driver}
                                        onChange={(e) => {
                                          if (row.type === 'race') {
                                            updateRaceStint(row.stintNum, 'driver', e.target.value);
                                          } else {
                                            updatePreSession(row.type, 'driver', e.target.value);
                                          }
                                        }}
                                        className="w-full rounded-md border border-[#334155] bg-[#0f172a] px-2.5 py-2 text-xs text-slate-100 focus:border-[#eab308] focus:outline-none"
                                      >
                                        {getSelectableDriversForRow(row.driver).map((d) => {
                                          const allowed = canAssignDriver(row.id, d);
                                          return (
                                            <option key={d} value={d} disabled={!allowed}>
                                              {d}{!allowed ? ' (limite 6)' : ''}
                                            </option>
                                          );
                                        })}
                                      </select>
                                    </div>
                                  </div>

                                  <div className="space-y-3">
                                    {stintMode === 'planning' && row.type === 'race' && (
                                      <div className="flex items-center justify-between gap-2 rounded-xl border border-[#334155] bg-[#0f172a]/85 px-3 py-2.5">
                                        <div className="min-w-0 space-y-0.5">
                                          <div className="flex items-center gap-1.5">
                                            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-200">
                                              Salvar Volta
                                            </span>
                                            {row.saveLaps > 0 && (
                                              <span
                                                className={`inline-flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 text-[9.5px] font-extrabold ${row.saveLaps === 2
                                                    ? 'border-amber-400/60 bg-amber-500/20 text-amber-300'
                                                    : 'border-emerald-400/60 bg-emerald-500/20 text-emerald-300'
                                                  }`}
                                              >
                                                🌿 STINT +{row.saveLaps}v
                                              </span>
                                            )}
                                          </div>
                                          <div className="text-[10.5px] font-mono text-slate-300">
                                            {row.saveLaps > 0
                                              ? `Meta: ${row.saveTargetFuelL.toFixed(2)} L/v${!telemetry.isElms && row.saveTargetEnergyPct
                                                ? ` • ${row.saveTargetEnergyPct.toFixed(2)}%/v`
                                                : ''
                                              }`
                                              : 'Toque para tentar +1 ou +2 voltas'}
                                          </div>
                                        </div>
                                        <div className="inline-flex shrink-0 items-center rounded-lg border border-[#334155] bg-[#020617] p-0.5 text-[11px] font-extrabold">
                                          {[
                                            { val: 0, label: 'ND' },
                                            { val: 1, label: '+1v' },
                                            { val: 2, label: '+2v' },
                                          ].map((opt) => {
                                            const isSelected = (row.saveLaps || 0) === opt.val;
                                            return (
                                              <button
                                                key={`m-save-opt-${row.stintNum}-${opt.val}`}
                                                type="button"
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  setStintSaveLaps(row.stintNum, opt.val);
                                                }}
                                                className={`rounded-md px-2 py-1 transition-all cursor-pointer active:scale-95 ${isSelected
                                                    ? opt.val === 2
                                                      ? 'bg-amber-500/25 text-amber-300 border border-amber-400/60'
                                                      : opt.val === 1
                                                        ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/60'
                                                        : 'bg-slate-700 text-white'
                                                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                                                  }`}
                                              >
                                                {opt.label}
                                              </button>
                                            );
                                          })}
                                        </div>
                                      </div>
                                    )}

                                    <div>
                                      <div className="mb-1.5 flex items-center justify-between text-[10px] font-semibold uppercase text-slate-400">
                                        <span>Pneus Início (Toque para alternar)</span>
                                      </div>
                                      <div className="grid grid-cols-4 gap-2">
                                        {TIRE_CORNERS.map(({ key }) => {
                                          const tireMeta = row.startTireMeta?.[key];
                                          const setStartVal = (val) => {
                                            if (row.type === 'race') {
                                              updateRaceStintTire(row.stintNum, 'tiresStart', key, val);
                                            } else {
                                              updatePreSessionTire(row.type, 'tiresStart', key, val);
                                            }
                                          };
                                          return (
                                            <StartTireToggleButton
                                              key={`m-p1-start-${key}`}
                                              corner={key}
                                              tireMeta={tireMeta}
                                              stintMode={stintMode}
                                              onToggle={() => setTirePitModalRowId(row.id)}
                                            />
                                          );
                                        })}
                                      </div>
                                    </div>

                                    {stintMode === 'race' && row.type === 'race' && (
                                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#334155] bg-[#0f172a]/60 px-2.5 py-2">
                                        <div className="flex items-center gap-1.5">
                                          <span className="text-[10px] font-semibold uppercase text-slate-400">
                                            Voltas:
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              updateRaceStint(
                                                row.stintNum,
                                                'lapsOverride',
                                                Math.max(1, (row.laps || 1) - 1)
                                              )
                                            }
                                            className="flex h-7 w-7 items-center justify-center rounded border border-[#334155] bg-[#1e293b] text-xs font-extrabold text-slate-200 hover:border-amber-500/60 hover:text-amber-300 active:scale-95 cursor-pointer"
                                            title="Diminuir 1 volta"
                                          >
                                            -
                                          </button>
                                          <FreeNumericInput
                                            min={1}
                                            allowDecimal={false}
                                            value={row.laps}
                                            onCommit={(val) =>
                                              updateRaceStint(
                                                row.stintNum,
                                                'lapsOverride',
                                                Math.max(1, Math.round(Number(val) || 1))
                                              )
                                            }
                                            className="w-12 rounded border border-[#334155] bg-[#1e293b] px-1 py-1 text-center font-mono text-xs font-bold text-white focus:border-[#eab308] focus:outline-none cursor-pointer"
                                          />
                                          <button
                                            type="button"
                                            onClick={() =>
                                              updateRaceStint(
                                                row.stintNum,
                                                'lapsOverride',
                                                Math.max(1, (row.laps || 1) + 1)
                                              )
                                            }
                                            className="flex h-7 w-7 items-center justify-center rounded border border-[#334155] bg-[#1e293b] text-xs font-extrabold text-slate-200 hover:border-emerald-500/60 hover:text-emerald-300 active:scale-95 cursor-pointer"
                                            title="Aumentar 1 volta"
                                          >
                                            +
                                          </button>
                                          <span className="text-[10px] text-slate-400">v</span>
                                          {row.isDurationOverridden && (
                                            <button
                                              type="button"
                                              onClick={() => {
                                                updateRaceStint(row.stintNum, 'lapsOverride', null);
                                                updateRaceStint(row.stintNum, 'durationMinOverride', null);
                                              }}
                                              className="text-[10px] text-amber-300 underline cursor-pointer"
                                              title="Restaurar voltas automáticas"
                                            >
                                              auto
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    )}

                                    {stintMode === 'planning' && (
                                      <div>
                                        <div className="mb-1.5 flex items-center justify-between text-[10px] font-semibold uppercase text-slate-400">
                                          <span>Pneus Fim Estimado ({row.laps}v)</span>
                                        </div>
                                        <div className="grid grid-cols-4 gap-2">
                                          {TIRE_CORNERS.map(({ key }) => {
                                            const estPct = row.endTireMeta?.[key]?.pct ?? 100;
                                            const isWet = Boolean(row.endTireMeta?.[key]?.isWet);
                                            return (
                                              <div
                                                key={`m-p1-plan-end-${key}`}
                                                className={`flex flex-col items-center justify-center rounded-md border px-2 py-1.5 font-mono text-xs font-semibold ${getTireBadgeClasses(
                                                  estPct
                                                )}`}
                                              >
                                                <span className="text-[10px] uppercase tracking-wider opacity-90 leading-none">
                                                  {key} {isWet ? '💧' : ''}
                                                </span>
                                                <span className="tabular-nums leading-tight mt-1 text-[11px] font-bold">
                                                  ~{estPct}%
                                                </span>
                                              </div>
                                            );
                                          })}
                                        </div>
                                      </div>
                                    )}

                                    {stintMode === 'race' && (
                                      <div>
                                        <div className="mb-1.5 flex items-center justify-between text-[10px] font-semibold uppercase text-slate-400">
                                          <span>Pneus Fim — Borracha Restante</span>
                                          {row.tiresEndEnabled && (
                                            <button
                                              type="button"
                                              onClick={() => {
                                                if (row.type === 'race') {
                                                  updateRaceStint(row.stintNum, 'tiresEndEnabled', false);
                                                } else {
                                                  updatePreSession(row.type, 'tiresEndEnabled', false);
                                                }
                                              }}
                                              className="inline-flex items-center gap-1 rounded border border-slate-600/70 bg-slate-800/80 px-2 py-0.5 text-[10px] font-semibold text-slate-300 transition-colors hover:border-red-500/50 hover:bg-red-500/10 hover:text-red-300"
                                            >
                                              × Desregistrar
                                            </button>
                                          )}
                                        </div>
                                        {!row.tiresEndEnabled ? (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              if (row.type === 'race') {
                                                updateRaceStint(row.stintNum, 'tiresEndEnabled', true);
                                              } else {
                                                updatePreSession(row.type, 'tiresEndEnabled', true);
                                              }
                                              setTiresEndModalTarget({
                                                type: row.type,
                                                stintNum: row.stintNum,
                                                label: row.label,
                                              });
                                            }}
                                            className="w-full rounded-md border border-dashed border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-300 transition-colors hover:border-amber-400 hover:bg-amber-500/20 cursor-pointer"
                                          >
                                            + Registrar Desgaste de Fim de Stint
                                          </button>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setTiresEndModalTarget({
                                                type: row.type,
                                                stintNum: row.stintNum,
                                                label: row.label,
                                              })
                                            }
                                            title="Clique para editar os 4 pneus"
                                            className="w-full grid grid-cols-4 gap-2 cursor-pointer"
                                          >
                                            {TIRE_CORNERS.map(({ key }) => {
                                              const val = Math.min(100, Math.max(0, Number(row.tiresEnd[key]) || 0));
                                              return (
                                                <div
                                                  key={`m-end-btn-${key}`}
                                                  className={`flex flex-col items-center justify-center rounded-md border px-2 py-1.5 text-xs font-mono font-semibold ${getTireBadgeClasses(
                                                    val
                                                  )}`}
                                                >
                                                  <span className="text-[10px] uppercase tracking-wider opacity-90 leading-none">
                                                    {key} {row.endTireMeta?.[key]?.tireId || ''}
                                                  </span>
                                                  <span className="tabular-nums leading-tight mt-1 text-[11px] font-bold">
                                                    {val}%
                                                  </span>
                                                </div>
                                              );
                                            })}
                                          </button>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </>
                              )}
                            </div>
                            {stintMode === 'race' && (
                              <CheckeredStripButton
                                done={isStintDone}
                                onToggle={() => toggleCompletedItem(row.id)}
                                roundedClass="rounded-r-xl"
                              />
                            )}
                          </div>
                        )}

                        {row.type === 'race' && !row.isLastStint && (() => {
                          const pitTireCount = getTireCountForScenario(row.pitScenario);
                          const nextRaceRow = enrichedSchedule.find(
                            (r) => r.type === 'race' && r.stintNum === row.stintNum + 1
                          );
                          const usedPitTireCount = TIRE_CORNERS.filter(
                            ({ key }) => nextRaceRow?.startTireMeta?.[key]?.mode === 'used'
                          ).length;
                          const tireLabelText =
                            pitTireCount <= 0
                              ? 'Manter'
                              : usedPitTireCount === pitTireCount
                                ? `${pitTireCount} Troca${pitTireCount > 1 ? 's' : ''} (Usado${pitTireCount > 1 ? 's' : ''})`
                                : usedPitTireCount > 0
                                  ? `${pitTireCount} Trocas (${usedPitTireCount} Usado${usedPitTireCount > 1 ? 's' : ''})`
                                  : `${pitTireCount} Troca${pitTireCount > 1 ? 's' : ''}`;
                          return (
                            <div className="relative pl-4">
                              <div
                                className={`pointer-events-none absolute left-1.5 top-0 bottom-0 w-px ${stintMode === 'planning' ? 'bg-indigo-500/35' : 'bg-amber-500/35'
                                  }`}
                              />
                              <span
                                className={`pointer-events-none absolute left-[3px] top-1/2 -translate-y-1/2 h-2 w-2 rounded-full ${stintMode === 'planning' ? 'bg-indigo-400' : 'bg-[#eab308]'
                                  }`}
                              />
                              <div
                                style={isPitDone ? CHECKERED_BG_STYLE : undefined}
                                className={`flex items-stretch overflow-hidden rounded-xl border transition-all ${stintMode === 'planning'
                                  ? 'border-indigo-500/45 bg-gradient-to-r from-[#161932] via-[#151828] to-[#131722]'
                                  : 'border-amber-500/45 bg-gradient-to-r from-[#271b0d] via-[#1c1610] to-[#171821]'
                                  } ${isPitDone ? 'opacity-85' : ''}`}
                              >
                                <div className="flex flex-1 min-w-0 flex-col gap-2 px-2.5 py-2">
                                  {/* Row 1: Pit Stop Title + Time Pill */}
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                      <div
                                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${stintMode === 'planning'
                                            ? 'border-indigo-400/40 bg-indigo-500/20 text-indigo-300'
                                            : 'border-amber-400/40 bg-amber-500/20 text-[#eab308]'
                                          }`}
                                      >
                                        <Wrench className="h-3.5 w-3.5" />
                                      </div>
                                      <div className="min-w-0 leading-tight">
                                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-white">
                                          Pit Stop {String(row.stintNum).padStart(2, '0')}
                                        </div>
                                        <div className="text-[10px] text-slate-400 truncate">
                                          {isPitDone ? 'Parada Concluída • ' : ''}Voltas {row.endLap} → {row.endLap + 1}
                                        </div>
                                      </div>
                                    </div>

                                    {stintMode === 'race' ? (
                                      <div className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-400/50 bg-[#0f172a]/80 px-2 py-1 text-[10.5px] font-mono font-extrabold text-amber-200">
                                        <Clock className="h-3 w-3 shrink-0 text-[#eab308]" />
                                        <FreeNumericInput
                                          min={0}
                                          allowDecimal={true}
                                          value={Number(row.pitStationarySec.toFixed(1))}
                                          onCommit={(val) =>
                                            updateRaceStint(row.stintNum, 'pitTotalSecOverride', val)
                                          }
                                          className={`w-11 rounded border px-1 py-0.5 text-center text-[10px] font-mono tabular-nums focus:outline-none ${row.isPitOverridden
                                            ? 'border-amber-400 bg-amber-500/15 text-amber-200 font-bold'
                                            : 'border-[#334155] bg-[#1e293b] text-white font-bold'
                                            }`}
                                        />
                                        <span>s</span>
                                        <span className="text-[9.5px] font-normal text-amber-300/90">(+{row.pitlaneLossSec}s)</span>
                                        {row.isPitOverridden && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              updateRaceStint(row.stintNum, 'pitTotalSecOverride', null)
                                            }
                                            className="rounded border border-slate-600 px-1 text-[9px] text-slate-300 hover:text-white cursor-pointer"
                                            title="Voltar ao cálculo automático"
                                          >
                                            auto
                                          </button>
                                        )}
                                      </div>
                                    ) : (
                                      <div className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-indigo-400/50 bg-[#0f172a]/80 px-2.5 py-1 text-[11px] font-mono font-extrabold text-indigo-200 whitespace-nowrap">
                                        <Clock className="h-3 w-3 shrink-0 text-indigo-300" />
                                        <span>{row.pitStationarySec.toFixed(1)}s</span>
                                        <span className="text-[10px] font-semibold text-slate-300">(+{row.pitlaneLossSec}s)</span>
                                      </div>
                                    )}
                                  </div>

                                  {/* Row 2: 4 Compact Mini-Cards (Pneus, Comb, Energia, Estratégia) */}
                                  <div className={`grid gap-1.5 ${telemetry.isElms ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-4'}`}>
                                    <div className="flex items-center gap-1.5 rounded-lg border border-slate-700/70 bg-[#0f172a]/65 px-2 py-1.5 min-w-0">
                                      <Disc className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                                      <div className="min-w-0 leading-tight">
                                        <div className={`truncate text-[10px] font-extrabold ${usedPitTireCount > 0 ? 'text-amber-300' : 'text-white'}`}>
                                          {tireLabelText}
                                        </div>
                                        {pitTireCount > 0 && (
                                          <div className="mt-0.5 flex items-center gap-0.5">
                                            {Array.from({ length: pitTireCount }).map((_, ti) => (
                                              <Disc
                                                key={`m-pt-${ti}`}
                                                className={`h-2.5 w-2.5 ${ti < usedPitTireCount ? 'text-amber-400' : 'text-[#22c55e]'}`}
                                              />
                                            ))}
                                          </div>
                                        )}
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-1.5 rounded-lg border border-slate-700/70 bg-[#0f172a]/65 px-2 py-1.5 min-w-0">
                                      <Fuel className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                                      <div className="min-w-0 leading-tight">
                                        <div className="text-[10.5px] font-mono font-extrabold text-white">
                                          {Math.round(row.deltaLiters || 0)}L
                                        </div>
                                        <div className="text-[9px] text-slate-400">Combustível</div>
                                      </div>
                                    </div>

                                    {!telemetry.isElms && (
                                      <div className="flex items-center gap-1.5 rounded-lg border border-slate-700/70 bg-[#0f172a]/65 px-2 py-1.5 min-w-0">
                                        <Zap className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                                        <div className="min-w-0 leading-tight">
                                          <div className="text-[10.5px] font-mono font-extrabold text-white">
                                            {Math.round(row.deltaEnergyPct || 0)}%
                                          </div>
                                          <div className="text-[9px] text-slate-400">Energia</div>
                                        </div>
                                      </div>
                                    )}

                                    <div className="flex items-center justify-center rounded-lg border border-slate-700/70 bg-[#0f172a]/65 px-1.5 py-1 min-w-0">
                                      <PitScenarioPicker
                                        value={row.pitScenario}
                                        onChange={(val) => updateRaceStint(row.stintNum, 'pitScenario', val)}
                                        row={row}
                                        params={params}
                                        stintMode={stintMode}
                                        compact={true}
                                      />
                                    </div>
                                  </div>
                                </div>
                                {stintMode === 'race' && (
                                  <CheckeredStripButton
                                    done={isPitDone}
                                    onToggle={() => toggleCompletedItem(`pit_${row.stintNum}`)}
                                    roundedClass="rounded-r-xl"
                                  />
                                )}
                              </div>
                            </div>
                          );
                        })()}
                      </React.Fragment>
                    );
                  })}
                </div>
                {stintMode === 'planning' ? (
                  <div className="flex flex-col sm:flex-row gap-2 border-t border-[#334155] bg-slate-800/60 p-3">
                    <button
                      type="button"
                      onClick={handleClearPlanning}
                      className="w-full sm:w-auto rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs font-bold uppercase tracking-wider text-red-300 transition-colors hover:bg-red-500/20 cursor-pointer"
                    >
                      Limpar Planejamento
                    </button>
                    <button
                      type="button"
                      onClick={handleExportPlanningToRace}
                      className="w-full flex-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-bold uppercase tracking-wider text-[#22c55e] transition-colors hover:bg-emerald-500/25 cursor-pointer"
                    >
                      Exportar Planejamento para Corrida
                    </button>
                  </div>
                ) : (
                  <div className="border-t border-[#334155] bg-slate-800/60 p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-[#0f172a]/80 px-3 py-2">
                      <div className="flex items-center gap-2">
                        <Trophy className="h-4 w-4 text-[#eab308]" />
                        <div>
                          <div className="text-[11px] font-bold text-slate-100">
                            Posição Final na Categoria
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {selectedClassMeta.label} • {activeCar.label}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-mono font-bold text-amber-300">P</span>
                        <FreeNumericInput
                          min={1}
                          allowDecimal={false}
                          placeholder="-"
                          value={activeCar.raceFinishPosition === 'DNF' ? '' : (activeCar.raceFinishPosition || '')}
                          onCommit={(val) => updateCarRaceFinishPosition(val)}
                          className="w-12 rounded-lg border border-[#334155] bg-[#1e293b] px-2 py-1 text-center font-mono text-sm font-extrabold text-amber-300 focus:border-[#eab308] focus:outline-none cursor-pointer"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateCarRaceFinishPosition(
                              activeCar.raceFinishPosition === 'DNF' ? null : 'DNF'
                            )
                          }
                          className={`rounded-lg border px-2 py-1 text-[11px] font-extrabold uppercase tracking-wider transition-colors cursor-pointer ${activeCar.raceFinishPosition === 'DNF'
                            ? 'border-red-500 bg-red-500/25 text-red-200'
                            : 'border-[#334155] bg-[#1e293b] text-slate-400 hover:border-red-500/50 hover:text-red-300'
                            }`}
                          title="Marcar corrida como DNF (não completou)"
                        >
                          DNF
                        </button>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleClearRace}
                      className="w-full rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs font-bold uppercase tracking-wider text-red-300 transition-colors hover:bg-red-500/20 cursor-pointer"
                    >
                      Limpar Dados da Corrida
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* PAGE 3 (SWIPE LEFT FROM CENTER): TIRE MANAGER OR CALENDAR */}
            <div className={`w-full shrink-0 snap-start px-4 py-4 space-y-4 ${mobilePage !== 2 ? 'max-h-[75dvh] overflow-hidden' : ''}`}>
              {/* TIRE MANAGER */}
              {mobileNavSection !== 'calendar' && (
                <div className="rounded-xl border border-[#334155] bg-[#1e293b] p-4 transition-opacity">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Disc className="h-4 w-4 text-[#22c55e]" />
                      <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                        Gerenciador de Pneus — Melhores para Reaproveitar
                      </h2>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {TIRE_CORNERS.map(({ key, label }) => {
                      const rec = tireRecommendations[key];
                      const best = rec?.best;
                      const second = rec?.secondBest;
                      return (
                        <button
                          type="button"
                          key={`m-p2-tm-${key}`}
                          onClick={() => setSelectedTireCornerModal(key)}
                          title={`Ver todos os pneus usados em ${key} (${label})`}
                          className="w-full text-left rounded-lg border border-[#334155] bg-[#0f172a]/90 p-3.5 flex flex-col justify-between cursor-pointer transition-colors hover:border-emerald-500/50 hover:bg-[#0f172a] active:scale-[0.99]"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-slate-200">
                                {key} <span className="font-normal text-slate-400">({label})</span>
                              </span>
                              <span className="rounded bg-emerald-500/15 border border-emerald-500/40 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#22c55e]">
                                SUGERIDO
                              </span>
                            </div>
                            {best ? (
                              <>
                                <div className="mt-2.5 flex items-baseline justify-between">
                                  <span
                                    className={`text-2xl font-extrabold font-mono tabular-nums ${getTireTextColor(
                                      best.pct
                                    )}`}
                                  >
                                    {best.pct}%
                                  </span>
                                  <span className="text-xs font-medium text-slate-300">
                                    <span className="font-mono font-bold text-amber-300 mr-1">
                                      {best.tireId}
                                    </span>
                                    ({best.sourceLabel})
                                  </span>
                                </div>
                                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                                  <div
                                    className={`h-full transition-all ${getTireBarColor(best.pct)}`}
                                    style={{ width: `${best.pct}%` }}
                                  />
                                </div>
                              </>
                            ) : (
                              <div className="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
                                <AlertTriangle className="h-3.5 w-3.5" />
                                <span>Sem dados</span>
                              </div>
                            )}
                          </div>
                          {second && (
                            <div className="mt-3 border-t border-[#334155]/70 pt-2 flex items-center justify-between text-[11px] text-slate-400">
                              <span>2ª melhor opção:</span>
                              <span className="font-mono tabular-nums text-slate-300">
                                {second.pct}% ({second.tireId} • {second.sourceLabel})
                              </span>
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {mobileNavSection === 'calendar' && (
                <div ref={mobileCalendarRef}>{calendarCard}</div>
              )}
            </div>

            {/* PAGE 4 (SWIPE LEFT 2x FROM CENTER): DRIVER RACE RANKING (HISTÓRICO MODO CORRIDA) */}
            <div className={`w-full shrink-0 snap-start px-4 py-4 space-y-4 ${mobilePage !== 3 ? 'max-h-[75dvh] overflow-hidden' : ''}`}>
              <div className="rounded-xl border border-[#334155] bg-[#1e293b] p-4 space-y-3">
                <div className="flex items-center gap-2 border-b border-[#334155] pb-3">
                  <Trophy className="h-4 w-4 text-[#eab308]" />
                  <div>
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-100">
                      Ranking de Pilotos (Histórico)
                    </h2>
                    <p className="text-[10px] text-slate-400">
                      Acumulado de voltas e stints no Modo Corrida
                    </p>
                  </div>
                </div>

                {savedRaceRanking.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#334155] bg-[#0f172a]/60 p-5 text-center text-xs text-slate-400">
                    Nenhuma corrida gravada ainda. No <strong>Modo Corrida</strong>, clique em <strong>Finalizar Corrida (Gravar)</strong> abaixo dos stints.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {savedRaceRanking.map((item, idx) => {
                      const bdayInfo = getUpcomingBirthdayInfo(
                        raceHistory?.driverProfiles?.[item.driver]?.birthDate
                      );
                      return (
                        <button
                          type="button"
                          key={`mob-rank-hist-${item.driver}`}
                          onClick={() => setSelectedRankingDriver(item.driver)}
                          className={`w-full text-left flex items-center justify-between gap-3 rounded-xl border px-3 py-3 transition-colors cursor-pointer ${bdayInfo
                            ? 'border-pink-500/60 bg-gradient-to-r from-pink-500/15 via-amber-500/10 to-[#0f172a] hover:border-pink-400'
                            : 'border-[#334155] bg-[#0f172a]/90 hover:border-amber-500/50'
                            }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-xs font-extrabold ${idx === 0
                                ? 'bg-amber-500/20 text-[#eab308] border border-amber-500/40'
                                : idx === 1
                                  ? 'bg-slate-400/20 text-slate-200 border border-slate-400/40'
                                  : idx === 2
                                    ? 'bg-orange-500/20 text-orange-300 border border-orange-500/40'
                                    : 'bg-slate-800 text-slate-400'
                                }`}
                            >
                              {idx + 1}
                            </span>
                            <div className="relative inline-block shrink-0 mr-1 mb-0.5">
                              <DriverAvatar90s driver={item.driver} size={44} />
                              {item.driver && item.driver !== 'ND' && (
                                <span className="pointer-events-none absolute -top-1 -right-2 flex flex-col items-center gap-0.5 rounded bg-[#0f172a]/90 p-0.5 border border-slate-700/80 shadow">
                                  <span className="text-[9px] leading-none">🇧🇷</span>
                                  {DRIVER_STATE_MAP[item.driver] && (
                                    <BrazilStateFlagSvg
                                      stateCode={DRIVER_STATE_MAP[item.driver].code}
                                      width={14}
                                      height={9}
                                    />
                                  )}
                                </span>
                              )}
                              {getDriverTla(item.driver) && (
                                <span className="pointer-events-none absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded-[3px] border border-amber-400/55 bg-[#09101c]/95 px-1.5 py-[1px] font-mono text-[8.5px] font-black leading-none tracking-[0.14em] text-[#facc15] shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                                  {getDriverTla(item.driver)}
                                </span>
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center flex-wrap gap-1.5">
                                <span className="truncate text-xs font-bold text-white">
                                  {item.driver}
                                </span>
                                {bdayInfo && (
                                  <span className="inline-flex items-center rounded-full border border-pink-400/50 bg-pink-500/20 px-1.5 py-0.5 text-[9px] font-extrabold text-pink-200">
                                    {bdayInfo.isToday
                                      ? '🎂 Hoje!'
                                      : bdayInfo.diffDays === 1
                                        ? '🎂 Amanhã!'
                                        : `🎂 ${bdayInfo.diffDays}d (${bdayInfo.dayMonth})`}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center flex-wrap text-[11px] font-mono text-slate-400">
                                <span>
                                  {item.stints} {item.stints === 1 ? 'stint' : 'stints'}
                                </span>
                                <DriverBioBadges driver={item.driver} raceHistory={raceHistory} />
                              </div>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-mono text-base font-extrabold tabular-nums text-[#eab308]">
                              {item.laps}
                            </div>
                            <div className="text-[10px] uppercase tracking-wider text-slate-500">
                              voltas
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* PAGE 5 (SWIPE LEFT 3x FROM CENTER): ENDURANCE HISTORY RANKING */}
            <div className={`w-full shrink-0 snap-start px-4 py-4 space-y-4 ${mobilePage !== 4 ? 'max-h-[75dvh] overflow-hidden' : ''}`}>
              <div className="rounded-xl border border-[#334155] bg-[#1e293b] p-4 space-y-3">
                <div className="flex items-center gap-2 border-b border-[#334155] pb-3">
                  <Flag className="h-4 w-4 text-[#22c55e]" />
                  <div>
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-100">
                      Histórico de Endurances
                    </h2>
                    <p className="text-[10px] text-slate-400">
                      Toque em uma corrida para ver quem pilotou
                    </p>
                  </div>
                </div>

                {(raceHistory?.races || []).length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#334155] bg-[#0f172a]/60 p-5 text-center text-xs text-slate-400">
                    Nenhum endurance registrado ainda no <strong>Modo Corrida</strong>.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {[...(raceHistory?.races || [])]
                      .sort((a, b) => {
                        const yA = parseInt(String(a.date || '').slice(0, 4), 10) || 2026;
                        const yB = parseInt(String(b.date || '').slice(0, 4), 10) || 2026;
                        if (yB !== yA) return yB - yA;
                        return (
                          getFinishPositionSortRank(a.position) -
                          getFinishPositionSortRank(b.position)
                        );
                      })
                      .map((race, idx, arr) => {
                        const raceYear = String(race.date || '').slice(0, 4) || '2026';
                        const prevYear = idx > 0 ? String(arr[idx - 1].date || '').slice(0, 4) || '2026' : raceYear;
                        const fmtDate = (iso) => {
                          if (!iso || !iso.includes('-')) return iso || '—';
                          const [y, m, d] = iso.split('-');
                          return `${d}/${m}/${y}`;
                        };
                        const raceDrivers = Array.isArray(race.drivers) ? race.drivers : [];
                        const computedTotalLaps =
                          raceDrivers.length > 0
                            ? raceDrivers.reduce((acc, d) => acc + (Number(d.laps) || 0), 0)
                            : Number(race.totalLaps) || 0;
                        return (
                          <React.Fragment key={`mob-endurance-${race.id}`}>
                            {idx > 0 && raceYear !== prevYear && (
                              <div className="flex items-center gap-2 py-1">
                                <div className="h-px flex-1 bg-[#334155]" />
                                <span className="font-mono text-[10px] font-bold tracking-wider text-slate-400">
                                  {raceYear}
                                </span>
                                <div className="h-px flex-1 bg-[#334155]" />
                              </div>
                            )}
                            <button
                              type="button"
                              onClick={() => setSelectedEnduranceRace(race)}
                              className="w-full text-left flex items-center justify-between gap-3 rounded-xl border border-[#334155] bg-[#0f172a]/90 px-3 py-2.5 hover:border-emerald-500/50 transition-colors cursor-pointer"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-extrabold ${getFinishPositionBadgeClass(
                                    race.position
                                  )}`}
                                >
                                  {formatFinishPositionLabel(race.position)}
                                </span>
                                <div className="min-w-0">
                                  <div className="truncate text-xs font-bold text-white">
                                    {race.circuit}
                                  </div>
                                  <div className="text-[10px] font-mono text-slate-400">
                                    {fmtDate(race.date)} {race.carLabel ? `• ${race.carLabel}` : ''}
                                  </div>
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <div className="font-mono text-xs font-bold text-[#22c55e]">
                                  {raceDrivers.length} pil.
                                </div>
                                <div className="font-mono text-[10px] text-slate-400">
                                  {computedTotalLaps}v
                                </div>
                              </div>
                            </button>
                          </React.Fragment>
                        );
                      })}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* DESKTOP VIEWPORT SPLIT LAYOUT (lg+) */}
          <main
            className={`hidden lg:flex lg:flex-1 lg:min-h-0 lg:flex-col lg:overflow-hidden w-full ${isPinLocked ? 'pointer-events-none select-none opacity-0' : ''
              }`}
          >
            {/* ÁREA 1 (FIXA NO TOPO): CARROS + PÍLULA + RESUMO + LINHA DO TEMPO */}
            <div className="w-full shrink-0 border-b border-[#1e293b]/90 bg-[#0f172a]/95 px-3 pt-3 pb-2.5 xl:px-4">
              <div className="flex w-full flex-row items-stretch gap-4">
                {/* Topo Esquerdo Fixo: Seletor de Carros + Pílula Chevron de Navegação */}
                <div className="flex w-[340px] xl:w-[360px] shrink-0 flex-col justify-between gap-2.5">
              {/* COMPACT 1-LINE TEAM MULTI-CAR SELECTOR (up to 4 cars) */}
              <div className="flex w-full items-center gap-1.5 flex-nowrap">
                {carOrder.map((slotId, idx) => {
                  const car = cars[slotId];
                  if (!car) return null;
                  const preset = CAR_SLOT_PRESETS[slotId] || CAR_SLOT_PRESETS['car-1'];
                  const carModel =
                    LMU_CARS.find((c) => c.id === car.carParams?.carId) ||
                    LMU_CARS.find((c) => c.classId === car.carParams?.carClass) ||
                    LMU_CARS[0];
                  const isActive = slotId === activeCar.id;
                  return (
                    <div
                      key={`desk-car-${slotId}`}
                      className={`flex flex-1 min-w-0 items-center justify-between rounded-xl border transition-all ${isActive
                        ? `${preset.ringClass} shadow-sm`
                        : 'border-[#334155] bg-[#1e293b]/70 text-slate-300 hover:border-slate-500 hover:text-white'
                        }`}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveCarId(slotId)}
                        className="flex flex-1 min-w-0 items-center justify-center gap-1.5 px-2 py-2 cursor-pointer"
                        title={`Selecionar Carro #${idx + 1}: ${car.label} (${carModel.name})`}
                      >
                        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${preset.dotClass}`} />
                        <ManufacturerLogo brand={carModel.brand} size={15} />
                        <span className="truncate text-[11px] font-extrabold tracking-wide">
                          {car.label || `#${idx + 1}`}
                        </span>
                      </button>
                      {carOrder.length > 1 && slotId !== 'car-1' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveCar(slotId);
                          }}
                          title={`Remover ${car.label}`}
                          className="mr-1 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-red-500/20 hover:text-red-300 cursor-pointer"
                        >
                          <X className="h-2.5 w-2.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
                {carOrder.length < 4 && (
                  <button
                    type="button"
                    onClick={handleAddCar}
                    title="Adicionar mais um carro da equipe (máximo 4)"
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-dashed border-[#334155] bg-[#0f172a]/70 px-2.5 py-2 text-[11px] font-bold text-slate-300 hover:border-amber-500/60 hover:text-amber-300 transition-colors cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5 shrink-0" />
                    {carOrder.length === 1 && <span>Carro</span>}
                  </button>
                )}
              </div>

              {/* DESKTOP CHEVRON SEGMENTED NAVIGATION BAR */}
              <nav
                aria-label="Navegação lateral desktop"
                className="flex w-full flex-1 min-h-[74px] items-stretch rounded-2xl border border-slate-600/65 bg-[#0a1120] p-1 shadow-[0_8px_24px_rgba(0,0,0,0.75)]"
              >
                {[
                  {
                    id: 'params',
                    label: 'Parâmetros de Corrida',
                    shortLabel: 'Ajustes',
                    renderIcon: () => <SlidersHorizontal className="h-5 w-5" strokeWidth={2.2} />,
                  },
                  {
                    id: 'tires',
                    label: 'Gerenciamento de Pneus',
                    shortLabel: 'Pneus',
                    badge: Math.max(0, remainingTiresCount),
                    renderIcon: () => (
                      <svg
                        viewBox="0 0 24 24"
                        className="h-5 w-5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={2.2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <circle cx="12" cy="12" r="9" />
                        <circle cx="12" cy="12" r="5" />
                        <circle cx="12" cy="12" r="1.5" />
                        <path d="M12 7v3.5M12 13.5V17M7 12h3.5M13.5 12H17" />
                      </svg>
                    ),
                  },
                  {
                    id: 'calendar',
                    label: 'Calendário',
                    shortLabel: 'Agenda',
                    renderIcon: () => <Calendar className="h-5 w-5" strokeWidth={2.2} />,
                  },
                  {
                    id: 'ranking',
                    label: 'Ranking de Pilotos',
                    shortLabel: 'Ranking',
                    renderIcon: () => (
                      <svg
                        viewBox="0 0 24 24"
                        className="h-5 w-5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={2.2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <rect x="3" y="13" width="5" height="7" rx="0.8" />
                        <rect x="9.5" y="7" width="5" height="13" rx="0.8" />
                        <rect x="16" y="15" width="5" height="5" rx="0.8" />
                        <path d="M12 10v3" strokeWidth={1.8} />
                      </svg>
                    ),
                  },
                  {
                    id: 'endurances',
                    label: 'Histórico de Endurances',
                    shortLabel: 'Histórico',
                    renderIcon: () => <Trophy className="h-5 w-5" strokeWidth={2.2} />,
                  },
                ].map((item, idx, arr) => {
                  const active = desktopSidebarTab === item.id;
                  const isFirst = idx === 0;
                  const isLast = idx === arr.length - 1;
                  const clipPath = isFirst
                    ? 'polygon(0% 0%, calc(100% - 9px) 0%, 100% 50%, calc(100% - 9px) 100%, 0% 100%)'
                    : isLast
                      ? 'polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%, 9px 50%)'
                      : 'polygon(0% 0%, calc(100% - 9px) 0%, 100% 50%, calc(100% - 9px) 100%, 0% 100%, 9px 50%)';
                  return (
                    <div
                      key={`desk-pill-${item.id}`}
                      className={`relative flex-1 min-w-0 transition-all duration-200 ${idx > 0 ? '-ml-[6px]' : ''} ${active
                        ? 'z-20 drop-shadow-[0_0_10px_rgba(234,179,8,0.45)]'
                        : 'z-10 hover:z-15'
                        }`}
                    >
                      <div
                        style={{ clipPath }}
                        className={`h-full w-full p-[1.5px] transition-colors duration-200 ${isFirst ? 'rounded-l-xl' : ''} ${isLast ? 'rounded-r-xl' : ''} ${active
                          ? 'bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500/85'
                          : 'bg-slate-600/45 hover:bg-slate-500/70'
                          }`}
                      >
                        <button
                          type="button"
                          aria-label={item.label}
                          aria-current={active ? 'page' : undefined}
                          onClick={() => setDesktopSidebarTab(item.id)}
                          style={{ clipPath }}
                          className={`relative flex h-full w-full flex-col items-center justify-center transition-all duration-200 active:scale-[0.98] cursor-pointer ${isFirst ? 'rounded-l-[10px] pr-2' : isLast ? 'rounded-r-[10px] pl-2.5' : 'pl-2.5 pr-2'} ${active
                            ? 'bg-gradient-to-b from-[#4a3b16] via-[#2b2416] to-[#1a1814] text-[#fde047]'
                            : 'bg-gradient-to-b from-[#1a2438] to-[#101828] text-slate-300 hover:from-[#222f48] hover:to-[#152035] hover:text-white'
                            }`}
                        >
                          <span className="relative inline-flex items-center justify-center">
                            {item.renderIcon()}
                            {item.badge !== undefined && (
                              <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#22c55e] px-1 font-mono text-[9.5px] font-extrabold tabular-nums text-slate-950 shadow-[0_0_8px_rgba(34,197,94,0.75)]">
                                {item.badge}
                              </span>
                            )}
                          </span>
                          <span className="mt-1.5 text-[10.5px] font-extrabold leading-none tracking-tight">
                            {item.shortLabel}
                          </span>
                          {active && (
                            <span className="pointer-events-none absolute bottom-0 left-1/2 h-[3px] w-7 -translate-x-1/2 rounded-t-full bg-[#facc15] shadow-[0_0_10px_rgba(250,204,21,0.95)]" />
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </nav>
                </div>

                {/* Topo Direito Fixo: Barra de Resumo + Linha do Tempo da Corrida */}
                <div className="flex-1 min-w-0 space-y-2">
              {/* ULTRA-COMPACT MINIMALIST SUMMARY STRIP (Desktop / Tablet) */}
              <div className="hidden sm:flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg border border-[#334155] bg-[#1e293b]/75 px-3.5 py-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => setCircuitModalOpen(true)}
                  title="Alterar circuito"
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#334155] bg-[#0f172a]/80 px-2.5 py-0.5 hover:border-amber-500/60 transition-colors cursor-pointer"
                >
                  <CircuitTrackSvg svgPath={selectedCircuit.svgPath} className="h-4 w-7 shrink-0 text-[#38bdf8]" />
                  <span className="text-xs font-bold text-slate-100">
                    {selectedCircuit.flag} {selectedCircuit.shortName}
                  </span>
                </button>
                <span className="hidden md:inline-block h-3.5 w-px bg-[#334155]" />
                <div className="flex items-center gap-1.5">
                  <Flag className="h-3.5 w-3.5 shrink-0 text-[#eab308]" />
                  <span className="text-slate-300">Stints</span>
                  <span className="font-mono text-sm font-extrabold tabular-nums text-white">{raceStintCount}</span>
                </div>
                <span className="hidden md:inline-block h-3.5 w-px bg-[#334155]" />
                <div className="flex items-center gap-1.5">
                  <Gauge className="h-3.5 w-3.5 shrink-0 text-[#22c55e]" />
                  <span className="text-slate-300">Voltas</span>
                  <span className="font-mono text-sm font-extrabold tabular-nums text-[#22c55e]">{totalEstimatedLaps}</span>
                </div>
                <span className="hidden md:inline-block h-3.5 w-px bg-[#334155]" />
                <div className="flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                  <span className="text-slate-300">Horário</span>
                  <span className="font-mono text-sm font-bold tabular-nums text-white">
                    {raceStints[0] ? formatMinutesToHHMM(raceStints[0].startMin) : '--:--'} →{' '}
                    {raceStints[raceStints.length - 1]
                      ? formatMinutesToHHMM(raceStints[raceStints.length - 1].endMin)
                      : '--:--'}
                  </span>
                </div>
                <span className="hidden md:inline-block h-3.5 w-px bg-[#334155]" />
                <div className="flex flex-wrap items-center gap-1.5">
                  {raceDriverStats.length > 0 ? (
                    raceDriverStats.map((d) => {
                      const firstName = d.driver.split(' ')[0];
                      return (
                        <div
                          key={`desk-strip-drv-${d.driver}`}
                          title={`${d.driver}: ${d.laps} voltas`}
                          className="inline-flex items-center gap-1 rounded-md border border-[#334155] bg-[#0f172a]/90 px-1.5 py-0.5"
                        >
                          <DriverAvatar90s driver={d.driver} size={18} />
                          <span className="text-[11px] font-bold text-slate-100">{firstName}</span>
                          <span className="font-mono text-[11px] font-extrabold text-amber-300 tabular-nums">
                            {d.laps}v
                          </span>
                        </div>
                      );
                    })
                  ) : (
                    <span className="inline-flex items-center gap-1 text-slate-400">
                      <Users className="h-3.5 w-3.5 text-[#eab308]" />
                      <span>0 pilotos</span>
                    </span>
                  )}
                </div>
                <span className="hidden md:inline-block h-3.5 w-px bg-[#334155]" />
                <div
                  className={`flex items-center gap-1.5 rounded px-2 py-0.5 ${remainingTiresCount < 0 ? 'bg-red-500/15 border border-red-500/40' : ''
                    }`}
                >
                  <Disc
                    className={`h-3.5 w-3.5 shrink-0 ${remainingTiresCount < 0 ? 'text-red-400' : 'text-[#22c55e]'
                      }`}
                  />
                  <span className="text-slate-300">Pneus</span>
                  <span
                    className={`font-mono text-sm font-extrabold tabular-nums ${remainingTiresCount < 0 ? 'text-red-400' : 'text-[#22c55e]'
                      }`}
                  >
                    {usedTiresCount}
                    <span className="text-xs font-normal text-slate-300"> / {availableTiresNum}</span>
                  </span>
                </div>
                <span className="hidden md:inline-block h-3.5 w-px bg-[#334155]" />
                <button
                  type="button"
                  onClick={() => setFuelInfoModalOpen(true)}
                  title="Ver detalhes de Fuel Ratio e Autonomia"
                  className="inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 hover:bg-slate-800/80 transition-colors cursor-pointer"
                >
                  <Fuel className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                  <span className="text-slate-300">Fuel Ratio</span>
                  <span className="font-mono text-sm font-extrabold tabular-nums text-amber-300">
                    {telemetry.isElms ? `${params.tankCapacityL}L` : `${telemetry.fuelRatio.toFixed(2)} L/%`}
                  </span>
                </button>
              </div>

              {/* DESKTOP RACE TIMELINE ("LINHA DO TEMPO DA CORRIDA") */}
              {enrichedSchedule.length > 0 && (() => {
                const timelineRows = enrichedSchedule.filter((r) => r.type === 'race');
                if (timelineRows.length === 0) return null;

                const timelineStartMin = timelineRows[0].startMin;
                const timelineEndMin = timelineRows[timelineRows.length - 1].endMin;
                const totalSpanMin = Math.max(1, timelineEndMin - timelineStartMin);

                const raceStartStr = raceStints[0] ? formatMinutesToHHMM(raceStints[0].startMin) : formatMinutesToHHMM(timelineStartMin);
                const raceEndStr = raceStints[raceStints.length - 1]
                  ? formatMinutesToHHMM(raceStints[raceStints.length - 1].endMin)
                  : formatMinutesToHHMM(timelineEndMin);

                // Active playhead in race mode (first uncompleted race stint)
                const activeRaceRow =
                  stintMode === 'race'
                    ? raceStints.find((r) => !completedItems[r.id]) || raceStints[raceStints.length - 1]
                    : null;
                const playheadPct = activeRaceRow
                  ? Math.min(
                    98,
                    Math.max(
                      2,
                      (((activeRaceRow.startMin + activeRaceRow.durationMin * 0.5) - timelineStartMin) / totalSpanMin) * 100
                    )
                  )
                  : null;

                const tickCount = 6;
                const axisTicks = Array.from({ length: tickCount + 1 }).map((_, idx) => {
                  const ratio = idx / tickCount;
                  const tickMin = timelineStartMin + totalSpanMin * ratio;
                  const lapNum = Math.max(1, Math.min(totalEstimatedLaps || 1, Math.round(1 + (Math.max(1, totalEstimatedLaps) - 1) * ratio)));
                  return {
                    ratio,
                    timeLabel: formatMinutesToHHMM(tickMin),
                    lapLabel: `V${lapNum}`,
                  };
                });

                return (
                  <div className="hidden md:block rounded-xl border border-[#334155]/90 bg-[#09101C] px-3.5 py-2.5 shadow-xl">
                    {/* Horizontal Segmented Timeline Bar */}
                    <div className="relative pt-11 pb-0.5">
                      <div className="flex w-full items-stretch gap-1">
                        {timelineRows.map((row, idx) => {
                          const widthPct = Math.max(5.5, (row.durationMin / totalSpanMin) * 100);
                          const isFirst = idx === 0;
                          const isLast = idx === timelineRows.length - 1;
                          const isDone = stintMode === 'race' && Boolean(completedItems[row.id]);
                          const isCurrent = activeRaceRow && activeRaceRow.id === row.id;
                          const isFuturePreview = stintMode === 'race' && !isDone && !isCurrent;
                          const pal = driverColorMap[row.driver] || DRIVER_TIMELINE_PALETTE[0];
                          const firstName = row.driver && row.driver !== 'ND' ? row.driver.split(' ')[0] : 'ND';

                          const blockClass = isFuturePreview
                            ? `border-dashed ${pal.dashed}`
                            : pal.block;

                          return (
                            <div
                              key={`tl-seg-${row.id}`}
                              style={{ width: `${widthPct}%` }}
                              className="relative flex flex-col min-w-0"
                            >
                              {/* Start Time Marker on First Stint Left Edge */}
                              {isFirst && (
                                <div className="pointer-events-none absolute left-0 -top-11 flex flex-col items-start">
                                  <span className="font-mono text-[10px] font-medium leading-none text-slate-400">
                                    {formatMinutesToHHMM(row.startMin)}
                                  </span>
                                  <span className="mt-1.5 h-7 w-px bg-slate-700/75" />
                                </div>
                              )}

                              {/* Pit Stop Marker + Timestamp on Seam Between Stints */}
                              {!isLast && (
                                <div
                                  title={`Pit Stop ${String(row.stintNum).padStart(2, '0')} (${row.pitStationarySec.toFixed(1)}s)`}
                                  className="pointer-events-none absolute -right-0.5 -top-11 z-10 flex translate-x-1/2 flex-col items-center"
                                >
                                  <span className="font-mono text-[10px] font-medium leading-none text-slate-400">
                                    {formatMinutesToHHMM(row.endMin)}
                                  </span>
                                  <span className="mt-1.5 inline-flex items-center gap-1 rounded-md border border-amber-500/55 bg-[#1a150c] px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-amber-300 shadow-[0_2px_8px_rgba(0,0,0,0.6)] whitespace-nowrap">
                                    <Wrench className="h-2.5 w-2.5 shrink-0 text-slate-300" />
                                    <span>P{row.stintNum} ({Math.round(row.pitStationarySec)}s)</span>
                                  </span>
                                  <span className="mt-0.5 h-1.5 w-px bg-slate-600/75" />
                                </div>
                              )}

                              {/* End Time Marker on Last Stint Right Edge */}
                              {isLast && (
                                <div className="pointer-events-none absolute right-0 -top-11 flex flex-col items-end">
                                  <span className="font-mono text-[10px] font-medium leading-none text-slate-400">
                                    {formatMinutesToHHMM(row.endMin)}
                                  </span>
                                  <span className="mt-1.5 h-7 w-px bg-slate-700/75" />
                                </div>
                              )}

                              {/* Stint Block */}
                              <button
                                type="button"
                                onClick={() => toggleDesktopStintCollapse(row.id)}
                                title={`${row.label} — ${row.driver} (${row.laps}v) • ${formatMinutesToHHMM(row.startMin)} → ${formatMinutesToHHMM(row.endMin)}`}
                                className={`relative flex h-10 w-full items-center justify-center rounded-lg border px-1.5 text-[10.5px] font-extrabold leading-tight text-center tracking-tight transition-all hover:brightness-110 cursor-pointer overflow-hidden ${blockClass} ${isDone ? 'opacity-90' : ''
                                  }`}
                              >
                                <span className="line-clamp-2 break-words">
                                  {row.label.toUpperCase()} — {firstName} ({row.laps}v)
                                </span>
                              </button>
                            </div>
                          );
                        })}
                      </div>

                      {playheadPct !== null && activeRaceRow && (
                        <div
                          style={{ left: `${playheadPct}%` }}
                          className="pointer-events-none absolute top-10 bottom-0 z-20 -translate-x-1/2 flex flex-col items-center"
                        >
                          <div className="h-full w-0.5 bg-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.85)]" />
                          <span className="mt-0.5 inline-flex items-center gap-1 rounded border border-cyan-400/60 bg-[#0C1527] px-1.5 py-0.5 font-mono text-[9px] font-extrabold text-cyan-300 shadow whitespace-nowrap">
                            <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 animate-pulse" />
                            AGORA ({formatMinutesToHHMM(activeRaceRow.startMin)}) • V{activeRaceRow.startLap} • {activeRaceRow.label.toUpperCase()}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

                </div>
              </div>
            </div>

            {/* ÁREAS 2 E 3 — CORPO INFERIOR DIVIDIDO COM ROLAGEM VERTICAL INDEPENDENTE */}
            <div className="flex flex-1 min-h-0 w-full flex-row gap-4 overflow-hidden px-3 pt-3 xl:px-4">
              {/* ÁREA 2 — LATERAL ESQUERDA (PARÂMETROS / PNEUS / AGENDA / RANKING / HISTÓRICO) */}
              <aside className="w-[340px] xl:w-[360px] shrink-0 h-full min-h-0 overflow-y-auto pr-1.5 pb-8 space-y-2.5 desktop-scroll">
              {/* 1. AJUSTES (PARÂMETROS DA CORRIDA) */}
              {desktopSidebarTab === 'params' && (
                <div className="rounded-xl border border-[#334155] bg-[#1e293b] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setMobileParamsOpen((prev) => !prev)}
                    className="flex w-full items-center justify-between border-b border-[#334155] bg-slate-800/80 px-4 py-3 text-left lg:cursor-default"
                  >
                    <div className="flex items-center gap-2">
                      <Gauge className="h-4 w-4 text-[#eab308]" />
                      <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                        Parâmetros da Corrida
                      </h2>
                    </div>
                    <span className="lg:hidden text-slate-400">
                      {mobileParamsOpen ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </span>
                  </button>

                  <div
                    className={`${mobileParamsOpen ? 'block' : 'hidden'} lg:block p-3 space-y-2.5 transition-opacity ${stintMode === 'race' ? 'opacity-25 pointer-events-none select-none' : ''
                      }`}
                  >
                    {/* 1. CARRO E PISTA */}
                    <div className="rounded-lg border border-[#334155] bg-[#0f172a]/55 overflow-hidden">
                      <button
                        type="button"
                        onClick={() => toggleDesktopParamSection('car_track')}
                        className="flex w-full items-center justify-between gap-2 bg-slate-800/70 px-3 py-2 text-left hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Car className="h-3.5 w-3.5 shrink-0 text-[#eab308]" />
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-200 truncate">
                            1. Carro e Pista
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {!desktopParamSections.car_track && (
                            <span className="font-mono text-[10px] text-amber-300 truncate max-w-[115px]">
                              {selectedClassMeta.label} • {selectedCircuit.shortName}
                            </span>
                          )}
                          {desktopParamSections.car_track ? (
                            <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                          )}
                        </div>
                      </button>

                      {desktopParamSections.car_track && (
                        <div className="p-2.5 space-y-2.5">
                          {/* Championship / Regulation Selector */}
                          <div className="rounded-lg border border-[#334155] bg-[#0f172a]/70 p-2.5">
                            <label className="mb-1.5 block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                              Campeonato / Regulamento
                            </label>
                            <div className="grid grid-cols-2 gap-1.5">
                              {[
                                { id: 'WEC', label: 'WEC', sub: 'Fuel + Energia Virt.' },
                                { id: 'ELMS', label: 'ELMS', sub: 'Somente Fuel (L)' },
                              ].map((reg) => {
                                const active = (params.championship || 'WEC') === reg.id;
                                return (
                                  <button
                                    type="button"
                                    key={reg.id}
                                    onClick={() => handleParamChange('championship', reg.id)}
                                    className={`rounded-md border px-2 py-1.5 text-left transition-colors cursor-pointer ${active
                                      ? 'border-amber-500 bg-amber-500/20 text-amber-200'
                                      : 'border-[#334155] bg-[#1e293b] text-slate-400 hover:text-slate-200'
                                      }`}
                                  >
                                    <div className="text-xs font-extrabold leading-tight">{reg.label}</div>
                                    <div className="text-[9px] opacity-80 leading-tight">{reg.sub}</div>
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Car & Class Selector */}
                          <div className="rounded-lg border border-[#334155] bg-[#0f172a]/70 p-2.5 space-y-2.5">
                            <div className="flex items-center gap-2.5">
                              <ManufacturerLogo brand={selectedCar.brand} size={32} />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${selectedClassMeta.badgeClass}`}
                                  >
                                    {selectedClassMeta.label}
                                  </span>
                                </div>
                                <div className="mt-0.5 text-xs font-bold leading-snug text-white">
                                  {selectedCar.name}
                                </div>
                              </div>
                            </div>

                            <div>
                              <label className="mb-1 block text-[10px] font-semibold uppercase text-slate-400">
                                Identificação do Carro (Aba)
                              </label>
                              <div className="flex items-center gap-1.5">
                                <select
                                  value={activeCar.label}
                                  onChange={(e) => handleUpdateCarLabel(activeCar.id, e.target.value)}
                                  className="flex-1 min-w-0 rounded-md border border-[#334155] bg-[#1e293b] px-2.5 py-1.5 text-xs font-bold text-slate-100 focus:border-[#eab308] focus:outline-none cursor-pointer"
                                >
                                  {!STANDARD_CAR_NAMES.includes(activeCar.label) && activeCar.label && (
                                    <option value={activeCar.label}>{activeCar.label}</option>
                                  )}
                                  {STANDARD_CAR_NAMES.map((carName) => (
                                    <option key={carName} value={carName}>
                                      {carName}
                                    </option>
                                  ))}
                                </select>
                                {carOrder.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => setCloneModalOpen(true)}
                                    title="Copiar estratégia deste carro para outro carro"
                                    className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-1.5 text-[10px] font-bold text-amber-200 hover:bg-amber-500/20 cursor-pointer shrink-0"
                                  >
                                    <Copy className="h-3 w-3" />
                                    <span>Copiar p/ outro</span>
                                  </button>
                                )}
                              </div>
                            </div>

                            <div>
                              <button
                                type="button"
                                onClick={() => setCarLineupModalOpen(true)}
                                className="w-full flex items-center justify-between gap-2 rounded-md border border-[#334155] bg-[#1e293b] px-2.5 py-1.5 text-left hover:border-amber-500/60 transition-colors cursor-pointer"
                                title="Escolher quais pilotos correrão neste carro (filtra a lista nos stints)"
                              >
                                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-200">
                                  <Users className="h-3.5 w-3.5 text-[#eab308]" />
                                  <span>Pilotos do Carro</span>
                                </span>
                                <span className="font-mono text-[10px] font-semibold text-amber-300 truncate max-w-[55%]">
                                  {activeCar.selectedDrivers?.length > 0
                                    ? `${activeCar.selectedDrivers.length}/6 (${activeCar.selectedDrivers
                                      .map((d) => d.split(' ')[0])
                                      .join(', ')})`
                                    : `Todos (${DRIVERS.length - 1})`}
                                </span>
                              </button>
                            </div>

                            <div className="grid grid-cols-[100px_1fr] gap-2">
                              <div>
                                <label className="mb-1 block text-[10px] font-semibold uppercase text-slate-400">
                                  Categoria
                                </label>
                                <select
                                  value={params.carClass || selectedCar.classId}
                                  onChange={(e) => {
                                    const nextClass = e.target.value;
                                    const firstCar = LMU_CARS.find((c) => c.classId === nextClass);
                                    setParams((prev) => ({
                                      ...prev,
                                      carClass: nextClass,
                                      carId: firstCar ? firstCar.id : prev.carId,
                                    }));
                                  }}
                                  className="w-full rounded-md border border-[#334155] bg-[#1e293b] px-2 py-1.5 text-xs font-semibold text-slate-100 focus:border-[#eab308] focus:outline-none cursor-pointer"
                                >
                                  {LMU_CAR_CLASSES.map((cls) => (
                                    <option key={cls.id} value={cls.id}>
                                      {cls.label}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <div>
                                <label className="mb-1 block text-[10px] font-semibold uppercase text-slate-400">
                                  Carro
                                </label>
                                <select
                                  value={selectedCar.id}
                                  onChange={(e) => handleParamChange('carId', e.target.value)}
                                  className="w-full rounded-md border border-[#334155] bg-[#1e293b] px-2 py-1.5 text-xs font-medium text-slate-100 focus:border-[#eab308] focus:outline-none cursor-pointer"
                                >
                                  {carsInSelectedClass.map((car) => (
                                    <option key={car.id} value={car.id}>
                                      {car.name}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>

                            <div>
                              <label className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase text-slate-400">
                                <MapPin className="h-3 w-3 text-[#eab308]" />
                                Circuito
                              </label>
                              <button
                                type="button"
                                onClick={() => setCircuitModalOpen(true)}
                                className="w-full flex items-center justify-between gap-3 rounded-lg border border-[#334155] bg-[#1e293b] px-3 py-2 text-left cursor-pointer transition-colors hover:border-amber-500/60 hover:bg-[#1e293b]/90 active:scale-[0.99]"
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                                    <span className="text-lg leading-none">{selectedCircuit.flag}</span>
                                    <span>{selectedCircuit.shortName}</span>
                                  </div>
                                  <div className="mt-0.5 text-[10px] text-slate-400">{selectedCircuit.country}</div>
                                </div>
                                <CircuitTrackSvg
                                  svgPath={selectedCircuit.svgPath}
                                  spin3d={true}
                                  className="h-12 w-24 shrink-0 text-[#eab308]"
                                />
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* 2. DATA E HORÁRIOS */}
                    <div className="rounded-lg border border-[#334155] bg-[#0f172a]/55 overflow-hidden">
                      <button
                        type="button"
                        onClick={() => toggleDesktopParamSection('date_time')}
                        className="flex w-full items-center justify-between gap-2 bg-slate-800/70 px-3 py-2 text-left hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Clock className="h-3.5 w-3.5 shrink-0 text-[#eab308]" />
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-200 truncate">
                            2. Data e Horários
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {!desktopParamSections.date_time && (
                            <span className="font-mono text-[10px] text-slate-300">
                              {params.sessionStart} • {params.raceDurationStr}
                            </span>
                          )}
                          {desktopParamSections.date_time ? (
                            <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                          )}
                        </div>
                      </button>

                      {desktopParamSections.date_time && (
                        <div className="p-2.5 grid grid-cols-2 gap-2.5">
                          <div className="col-span-2">
                            <label className="mb-1 flex items-center gap-1 text-[11px] font-medium text-slate-400">
                              <Calendar className="h-3 w-3 text-[#eab308]" />
                              Data da Corrida
                            </label>
                            <input
                              type="date"
                              value={params.raceDate || ''}
                              onClick={(e) => {
                                try {
                                  e.currentTarget.showPicker?.();
                                } catch {
                                  // ignore if unsupported
                                }
                              }}
                              onChange={(e) => handleParamChange('raceDate', e.target.value)}
                              className="w-full rounded-lg border border-[#334155] bg-[#0f172a] px-2.5 py-2 text-sm font-mono text-slate-100 focus:border-[#eab308] focus:outline-none cursor-pointer"
                            />
                          </div>

                          <div className="col-span-2 grid grid-cols-2 gap-4">
                            <div>
                              <label className="mb-1 flex items-center gap-1 text-[11px] font-medium text-slate-400">
                                <Clock className="h-3 w-3 text-[#eab308]" />
                                Início da Sessão
                              </label>
                              <SplitHourMinInput
                                value={params.sessionStart}
                                maxHours={23}
                                minTotalMin={0}
                                onCommit={(val) => handleParamChange('sessionStart', val)}
                              />
                            </div>

                            <div>
                              <label className="mb-1 flex items-center gap-1 text-[11px] font-medium text-slate-400">
                                <Timer className="h-3 w-3 text-[#eab308]" />
                                Duração Corrida
                              </label>
                              <SplitHourMinInput
                                value={params.raceDurationStr}
                                maxHours={99}
                                minTotalMin={10}
                                onCommit={(val) => handleParamChange('raceDurationStr', val)}
                              />
                            </div>
                          </div>

                          <div className="col-span-2">
                            <label className="mb-1 flex items-center gap-1 text-[11px] font-medium text-slate-400">
                              <Gauge className="h-3 w-3 text-[#22c55e]" />
                              Tempo de Volta
                            </label>
                            <SplitLapTimeInput
                              value={params.lapTimeStr}
                              onCommit={(val) => handleParamChange('lapTimeStr', val)}
                            />
                          </div>

                          <div>
                            <label className="mb-1 block text-[11px] font-medium text-slate-400">
                              Free Practice (min)
                            </label>
                            <FreeNumericInput
                              min={0}
                              allowDecimal={false}
                              value={params.fpDurationMin}
                              onCommit={(val) => handleParamChange('fpDurationMin', val)}
                              className="w-full rounded-lg border border-[#334155] bg-[#0f172a] px-2.5 py-2 text-sm font-mono tabular-nums text-slate-100 focus:border-[#eab308] focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="mb-1 block text-[11px] font-medium text-slate-400">
                              Qualy (min)
                            </label>
                            <FreeNumericInput
                              min={0}
                              allowDecimal={false}
                              value={params.qualyDurationMin}
                              onCommit={(val) => handleParamChange('qualyDurationMin', val)}
                              className="w-full rounded-lg border border-[#334155] bg-[#0f172a] px-2.5 py-2 text-sm font-mono tabular-nums text-slate-100 focus:border-[#eab308] focus:outline-none"
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    {/* 3. ENERGIA E COMBUSTÍVEL */}
                    <div className="rounded-lg border border-[#334155] bg-[#0f172a]/55 overflow-hidden">
                      <button
                        type="button"
                        onClick={() => toggleDesktopParamSection('fuel_energy')}
                        className="flex w-full items-center justify-between gap-2 bg-slate-800/70 px-3 py-2 text-left hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Fuel className="h-3.5 w-3.5 shrink-0 text-[#eab308]" />
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-200 truncate">
                            3. Energia e Combustível
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {!desktopParamSections.fuel_energy && (
                            <span className="font-mono text-[10px] text-emerald-300">
                              {telemetry.isElms ? `${params.tankCapacityL}L` : `${params.virtualEnergyPerLapPct}%/v`} • {params.fuelPerLapL}L/v
                            </span>
                          )}
                          {desktopParamSections.fuel_energy ? (
                            <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                          )}
                        </div>
                      </button>

                      {desktopParamSections.fuel_energy && (
                        <div className="p-2.5 grid grid-cols-2 gap-2.5">
                          {telemetry.isElms && (
                            <div>
                              <label className="mb-1 flex items-center gap-1 text-[11px] font-medium text-slate-400">
                                <Fuel className="h-3 w-3 text-[#eab308]" />
                                Tanque (Litros)
                              </label>
                              <FreeNumericInput
                                min={1}
                                allowDecimal={false}
                                value={params.tankCapacityL}
                                onCommit={(val) => handleParamChange('tankCapacityL', val)}
                                className="w-full rounded-lg border border-[#334155] bg-[#0f172a] px-2.5 py-2 text-sm font-mono tabular-nums text-slate-100 focus:border-[#eab308] focus:outline-none"
                              />
                            </div>
                          )}

                          <div className={telemetry.isElms ? '' : 'col-span-2'}>
                            <label className="mb-1 flex items-center gap-1 text-[11px] font-medium text-slate-400">
                              <Fuel className="h-3 w-3 text-slate-400" />
                              Consumo (L/volta)
                            </label>
                            <FreeNumericInput
                              min={0.1}
                              allowDecimal={true}
                              value={params.fuelPerLapL}
                              onCommit={(val) => handleParamChange('fuelPerLapL', val)}
                              className="w-full rounded-lg border border-[#334155] bg-[#0f172a] px-2.5 py-2 text-sm font-mono tabular-nums text-slate-100 focus:border-[#eab308] focus:outline-none"
                            />
                          </div>

                          {!telemetry.isElms && (
                            <div className="col-span-2">
                              <label className="mb-1 flex items-center gap-1 text-[11px] font-medium text-slate-400">
                                <Zap className="h-3 w-3 text-[#22c55e]" />
                                Energia Virt. (%/v)
                              </label>
                              <FreeNumericInput
                                min={0.1}
                                allowDecimal={true}
                                value={params.virtualEnergyPerLapPct}
                                onCommit={(val) => handleParamChange('virtualEnergyPerLapPct', val)}
                                className="w-full rounded-lg border border-[#334155] bg-[#0f172a] px-2.5 py-2 text-sm font-mono tabular-nums text-slate-100 focus:border-[#eab308] focus:outline-none"
                              />
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* 4. PNEUS E PITSTOP */}
                    <div className="rounded-lg border border-[#334155] bg-[#0f172a]/55 overflow-hidden">
                      <button
                        type="button"
                        onClick={() => toggleDesktopParamSection('tires_pit')}
                        className="flex w-full items-center justify-between gap-2 bg-slate-800/70 px-3 py-2 text-left hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Disc className="h-3.5 w-3.5 shrink-0 text-[#22c55e]" />
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-200 truncate">
                            4. Pneus e Pitstop
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {!desktopParamSections.tires_pit && (
                            <span className="font-mono text-[10px] text-slate-300">
                              {remainingTiresCount} pneus • {params.pitlaneLossSec ?? 30}s
                            </span>
                          )}
                          {desktopParamSections.tires_pit ? (
                            <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                          )}
                        </div>
                      </button>

                      {desktopParamSections.tires_pit && (
                        <div className="p-2.5 space-y-2.5">
                          <div className="rounded-lg border border-[#334155] bg-[#0f172a]/50 p-2.5 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  const laps = Math.max(1, Number(wearCalcLaps) || 10);
                                  const nextVals = {};
                                  TIRE_CORNERS.forEach(({ key }) => {
                                    const rate = Number(params.tireWearPerLapPct?.[key] ?? 1);
                                    nextVals[key] =
                                      wearCalcMode === 'remaining'
                                        ? Math.max(0, Math.round((100 - laps * rate) * 10) / 10)
                                        : Math.min(100, Math.round(laps * rate * 10) / 10);
                                  });
                                  setWearCalcValues(nextVals);
                                  setTireWearCalcOpen(true);
                                }}
                                title="Abrir calculadora de desgaste (Regra de 3)"
                                className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-300 hover:text-amber-300 transition-colors cursor-pointer"
                              >
                                <Disc className="h-3 w-3 text-[#eab308]" />
                                <span>Desgaste Estimado (%/volta)</span>
                                <span className="inline-flex items-center gap-0.5 rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-bold text-amber-300">
                                  <Calculator className="h-2.5 w-2.5" />
                                  Calculadora
                                </span>
                              </button>
                              <span className="font-mono text-[10px] text-slate-400">
                                Stint {telemetry.maxStintLaps}v
                              </span>
                            </div>
                            <div className="grid grid-cols-4 gap-1.5">
                              {TIRE_CORNERS.map(({ key }) => {
                                const wear = Number(params.tireWearPerLapPct?.[key] ?? 1);
                                const estEnd = Math.max(0, Math.round(100 - telemetry.maxStintLaps * wear));
                                return (
                                  <div key={`d-wear-${key}`} className="flex flex-col gap-1">
                                    <label className="text-center font-mono text-[10px] font-bold text-slate-400">
                                      {key}
                                    </label>
                                    <FreeNumericInput
                                      min={0}
                                      allowDecimal={true}
                                      value={params.tireWearPerLapPct?.[key] ?? 0}
                                      onCommit={(val) =>
                                        handleParamChange('tireWearPerLapPct', {
                                          ...DEFAULT_CAR_PARAMS.tireWearPerLapPct,
                                          ...(params.tireWearPerLapPct || {}),
                                          [key]: val,
                                        })
                                      }
                                      className="w-full rounded-md border border-[#334155] bg-[#0f172a] px-1.5 py-1.5 text-center text-xs font-mono tabular-nums text-slate-100 focus:border-[#eab308] focus:outline-none"
                                    />
                                    <span className={`text-center font-mono text-[9.5px] font-bold ${getTireTextColor(estEnd)}`}>
                                      ~{estEnd}%
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          <div>
                            <label className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-400">
                              <span className="flex items-center gap-1">
                                <Disc className="h-3 w-3 text-[#22c55e]" />
                                Pneus Disponíveis
                              </span>
                              <span
                                className={`font-mono text-[10px] ${remainingTiresCount < 0 ? 'text-red-400 font-semibold' : 'text-slate-400'
                                  }`}
                              >
                                Utilizados: {usedTiresCount} • Restantes: {remainingTiresCount}
                              </span>
                            </label>
                            <div className="flex items-center gap-2.5">
                              <FreeNumericInput
                                min={0}
                                allowDecimal={false}
                                value={params.availableTires ?? 24}
                                onCommit={(val) => handleParamChange('availableTires', val)}
                                className="w-16 shrink-0 rounded-lg border border-[#334155] bg-[#0f172a] px-2 py-1.5 text-center text-sm font-mono font-bold tabular-nums text-slate-100 focus:border-[#eab308] focus:outline-none"
                              />
                              <div className="flex flex-1 flex-wrap items-center gap-1">
                                {Array.from({ length: Math.min(availableTiresNum, 48) }).map((_, idx) => (
                                  <MiniPirelliTire key={`d-tire-${idx}`} size={15} />
                                ))}
                                {availableTiresNum > 48 && (
                                  <span className="font-mono text-[10px] font-bold text-amber-300">
                                    +{availableTiresNum - 48}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Pitstop Times */}
                          <div className="border-t border-[#334155] pt-2.5">
                            <div className="mb-2 flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-300">
                              <div className="flex items-center gap-1.5">
                                <Wrench className="h-3.5 w-3.5 text-[#eab308]" />
                                <span>Pitstop LMU (Dinâmico)</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => setPitInfoModalOpen(true)}
                                title="Informações de tempos de Pitstop LMU"
                                aria-label="Informações de tempos de Pitstop LMU"
                                className="flex h-5 w-5 items-center justify-center rounded-full border border-slate-500/70 bg-slate-800 text-[11px] font-bold text-slate-200 hover:border-[#eab308] hover:text-[#eab308] transition-colors cursor-pointer"
                              >
                                ?
                              </button>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs text-slate-300 font-medium">Pitlane Loss (passagem)</span>
                              <div className="flex items-center gap-1">
                                <FreeNumericInput
                                  min={0}
                                  allowDecimal={false}
                                  value={params.pitlaneLossSec ?? 30}
                                  onCommit={(val) => handleParamChange('pitlaneLossSec', val)}
                                  className="w-16 rounded-md border border-[#334155] bg-[#0f172a] px-2 py-1 text-right text-xs font-mono tabular-nums text-slate-100 focus:border-[#eab308] focus:outline-none"
                                />
                                <span className="text-xs text-slate-500">s</span>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={handleReset}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#334155] bg-[#0f172a] px-3 py-2 text-xs font-semibold text-slate-300 transition-colors hover:border-slate-500 hover:text-white cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5 text-slate-400" />
                        <span>Resetar Estratégia</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* 2. PNEUS (GERENCIADOR DE PNEUS) */}
              {desktopSidebarTab === 'tires' && (
                <div className="rounded-xl border border-slate-700/80 bg-gradient-to-b from-[#1e293b] to-[#0f172a]/90 p-4 shadow-xl space-y-3.5">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-700/70 pb-3">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/40 bg-emerald-500/15 shadow-[0_0_12px_rgba(34,197,94,0.2)]">
                        <Disc className="h-4 w-4 text-[#22c55e]" />
                      </div>
                      <div>
                        <h2 className="text-xs font-extrabold uppercase tracking-wider text-white">
                          Gerenciador de Pneus
                        </h2>
                        <p className="text-[10px] text-slate-400">
                          Melhores opções para reaproveitar
                        </p>
                      </div>
                    </div>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums ${usedTiresCount > availableTiresNum
                        ? 'border-red-500/50 bg-red-500/15 text-red-400'
                        : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                        }`}
                    >
                      {usedTiresCount}/{availableTiresNum}
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {TIRE_CORNERS.map(({ key, label }) => {
                      const rec = tireRecommendations[key];
                      const best = rec?.best;
                      const second = rec?.secondBest;
                      return (
                        <button
                          type="button"
                          key={`desk-side-tire-${key}`}
                          onClick={() => setSelectedTireCornerModal(key)}
                          className="group w-full text-left rounded-xl border border-slate-700/80 bg-[#0f172a]/90 p-3.5 hover:border-emerald-400/60 hover:bg-[#0f172a] hover:shadow-[0_0_16px_rgba(34,197,94,0.12)] transition-all cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="rounded-md border border-slate-600/80 bg-[#1e293b] px-2 py-0.5 font-mono text-xs font-extrabold text-white">
                                {key}
                              </span>
                              <span className="text-xs font-medium text-slate-300">
                                {label}
                              </span>
                            </div>
                            {best ? (
                              <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-[#4ade80]">
                                Sugerido
                              </span>
                            ) : (
                              <span className="text-[11px] text-slate-500">Sem dados</span>
                            )}
                          </div>

                          {best && (
                            <>
                              <div className="mt-2.5 flex items-baseline justify-between gap-2">
                                <span className={`font-mono text-2xl font-black tabular-nums ${getTireTextColor(best.pct)}`}>
                                  {best.pct}%
                                </span>
                                <div className="text-right font-mono text-xs">
                                  <span className="font-bold text-amber-300">{best.tireId}</span>
                                  <span className="ml-1.5 text-slate-400">({best.sourceLabel})</span>
                                </div>
                              </div>

                              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                                <div
                                  className={`h-full rounded-full transition-all duration-300 ${getTireBarColor(best.pct)}`}
                                  style={{ width: `${Math.max(4, Math.min(100, best.pct))}%` }}
                                />
                              </div>

                              <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-800/90 pt-2 text-[11px]">
                                {second ? (
                                  <span className="font-mono text-slate-400">
                                    2ª opção: <span className="font-semibold text-slate-200">{second.pct}%</span> ({second.tireId} · {second.sourceLabel})
                                  </span>
                                ) : (
                                  <span className="text-slate-500">Sem 2ª opção</span>
                                )}
                                <span className="shrink-0 text-[10px] font-semibold text-emerald-400/90 group-hover:text-emerald-300">
                                  Detalhes →
                                </span>
                              </div>
                            </>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 3. AGENDA (CALENDÁRIO LMU) */}
              {desktopSidebarTab === 'calendar' && (
                <div ref={desktopCalendarRef}>{calendarCard}</div>
              )}

              {/* 4. RANKING DE PILOTOS */}
              {desktopSidebarTab === 'ranking' && (
                <div className="rounded-xl border border-[#334155] bg-[#1e293b] p-4 space-y-3">
                  <div className="flex items-center gap-2 border-b border-[#334155] pb-2.5">
                    <Trophy className="h-4 w-4 text-[#eab308]" />
                    <div>
                      <h2 className="text-xs font-bold uppercase tracking-wider text-slate-100">
                        Ranking de Pilotos
                      </h2>
                      <p className="text-[10px] text-slate-400">
                        Acumulado de voltas e stints no Modo Corrida
                      </p>
                    </div>
                  </div>
                  {savedRaceRanking.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#334155] bg-[#0f172a]/60 p-4 text-center text-xs text-slate-400">
                      Nenhuma corrida gravada ainda.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {savedRaceRanking.map((item, idx) => {
                        const bdayInfo = getUpcomingBirthdayInfo(
                          raceHistory?.driverProfiles?.[item.driver]?.birthDate
                        );
                        return (
                          <button
                            type="button"
                            key={`desk-side-rank-${item.driver}`}
                            onClick={() => setSelectedRankingDriver(item.driver)}
                            className={`w-full text-left flex items-center justify-between gap-2.5 rounded-xl border px-3 py-3 transition-colors cursor-pointer ${bdayInfo
                              ? 'border-pink-500/60 bg-gradient-to-r from-pink-500/15 via-amber-500/10 to-[#0f172a] hover:border-pink-400'
                              : 'border-[#334155] bg-[#0f172a]/90 hover:border-amber-500/50'
                              }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-extrabold ${idx === 0
                                  ? 'bg-amber-500/20 text-[#eab308] border border-amber-500/40'
                                  : idx === 1
                                    ? 'bg-slate-400/20 text-slate-200 border border-slate-400/40'
                                    : idx === 2
                                      ? 'bg-orange-500/20 text-orange-300 border border-orange-500/40'
                                      : 'bg-slate-800 text-slate-400'
                                  }`}
                              >
                                {idx + 1}
                              </span>
                              <div className="relative inline-block shrink-0 mr-1 mb-0.5">
                                <DriverAvatar90s driver={item.driver} size={46} />
                                {item.driver && item.driver !== 'ND' && (
                                  <span className="pointer-events-none absolute -top-1 -right-2 flex flex-col items-center gap-0.5 rounded bg-[#0f172a]/90 p-0.5 border border-slate-700/80 shadow">
                                    <span className="text-[9px] leading-none">🇧🇷</span>
                                    {DRIVER_STATE_MAP[item.driver] && (
                                      <BrazilStateFlagSvg
                                        stateCode={DRIVER_STATE_MAP[item.driver].code}
                                        width={14}
                                        height={9}
                                      />
                                    )}
                                  </span>
                                )}
                                {getDriverTla(item.driver) && (
                                  <span className="pointer-events-none absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded-[3px] border border-amber-400/55 bg-[#09101c]/95 px-1.5 py-[1px] font-mono text-[8.5px] font-black leading-none tracking-[0.14em] text-[#facc15] shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                                    {getDriverTla(item.driver)}
                                  </span>
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center flex-wrap gap-1">
                                  <span className="truncate text-xs font-bold text-white">
                                    {item.driver}
                                  </span>
                                  {bdayInfo && (
                                    <span className="inline-flex items-center rounded-full border border-pink-400/50 bg-pink-500/20 px-1.5 py-0.5 text-[9px] font-extrabold text-pink-200">
                                      {bdayInfo.isToday
                                        ? '🎂 Hoje!'
                                        : bdayInfo.diffDays === 1
                                          ? '🎂 Amanhã!'
                                          : `🎂 ${bdayInfo.diffDays}d`}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center flex-wrap text-[10px] font-mono text-slate-400">
                                  <span>
                                    {item.stints} {item.stints === 1 ? 'stint' : 'stints'}
                                  </span>
                                  <DriverBioBadges driver={item.driver} raceHistory={raceHistory} />
                                </div>
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="font-mono text-sm font-extrabold tabular-nums text-[#eab308]">
                                {item.laps}
                              </div>
                              <div className="text-[9px] uppercase tracking-wider text-slate-500">
                                voltas
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* 5. HISTÓRICO DE ENDURANCES */}
              {desktopSidebarTab === 'endurances' && (
                <div className="rounded-xl border border-[#334155] bg-[#1e293b] p-4 space-y-3">
                  <div className="flex items-center gap-2 border-b border-[#334155] pb-2.5">
                    <Flag className="h-4 w-4 text-[#22c55e]" />
                    <div>
                      <h2 className="text-xs font-bold uppercase tracking-wider text-slate-100">
                        Histórico de Endurances
                      </h2>
                      <p className="text-[10px] text-slate-400">
                        Clique na corrida para ver os pilotos
                      </p>
                    </div>
                  </div>
                  {(raceHistory?.races || []).length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#334155] bg-[#0f172a]/60 p-4 text-center text-xs text-slate-400">
                      Nenhum endurance registrado ainda.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {[...(raceHistory?.races || [])]
                        .sort((a, b) => {
                          const dateCmp = String(b.date || '').localeCompare(String(a.date || ''));
                          if (dateCmp !== 0) return dateCmp;
                          return getFinishPositionSortRank(a.position) - getFinishPositionSortRank(b.position);
                        })
                        .map((race, idx, arr) => {
                          const fmtDate = (iso) => {
                            if (!iso || !iso.includes('-')) return iso || '—';
                            const [y, m, d] = iso.split('-');
                            return `${d}/${m}/${y}`;
                          };
                          const raceYear = String(race.date || '').slice(0, 4);
                          const prevYear = idx > 0 ? String(arr[idx - 1].date || '').slice(0, 4) : raceYear;
                          const showYearDivider = idx > 0 && raceYear && prevYear && raceYear !== prevYear;
                          const raceDrivers = Array.isArray(race.drivers) ? race.drivers : [];
                          const computedTotalLaps = raceDrivers.reduce(
                            (acc, d) => acc + (Number(d.laps) || 0),
                            0
                          );
                          return (
                            <React.Fragment key={`desk-side-end-${race.id}`}>
                              {showYearDivider && (
                                <div className="flex items-center gap-2 py-1">
                                  <div className="h-px flex-1 bg-[#334155]" />
                                  <span className="font-mono text-[10px] font-bold tracking-wider text-slate-400">
                                    {raceYear}
                                  </span>
                                  <div className="h-px flex-1 bg-[#334155]" />
                                </div>
                              )}
                              <button
                                type="button"
                                onClick={() => setSelectedEnduranceRace(race)}
                                className="w-full text-left flex items-center justify-between gap-3 rounded-xl border border-[#334155] bg-[#0f172a]/90 px-3.5 py-3.5 hover:border-emerald-500/50 transition-colors cursor-pointer"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <span
                                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-extrabold ${getFinishPositionBadgeClass(
                                      race.position
                                    )}`}
                                  >
                                    {formatFinishPositionLabel(race.position)}
                                  </span>
                                  <div className="min-w-0">
                                    <div className="truncate text-sm font-bold text-white">
                                      {race.circuit}
                                    </div>
                                    <div className="text-[11px] font-mono text-slate-400">
                                      {fmtDate(race.date)} {race.carLabel ? `• ${race.carLabel}` : ''}
                                    </div>
                                  </div>
                                </div>
                                <div className="text-right shrink-0">
                                  <div className="font-mono text-sm font-extrabold text-[#22c55e]">
                                    {raceDrivers.length} pil.
                                  </div>
                                  <div className="font-mono text-[11px] text-slate-400">
                                    {computedTotalLaps}v
                                  </div>
                                </div>
                              </button>
                            </React.Fragment>
                          );
                        })}
                    </div>
                  )}
                </div>
              )}
              </aside>

              {/* ÁREA 3 — LATERAL DIREITA (LISTA DE STINTS E PIT STOPS) */}
              <section className="flex-1 min-w-0 h-full min-h-0 overflow-y-auto pr-1.5 pb-8 space-y-3 desktop-scroll">
              {/* STINTS SCHEDULE PANEL */}
              <div className="rounded-xl border border-[#334155] bg-[#1e293b]">

                {/* DESKTOP TABLE (md+) */}
                <div className="hidden md:block rounded-xl bg-[#0f172a]/70 px-3 py-2">
                  <table className="w-full border-separate border-spacing-y-3 text-left text-xs">
                    <tbody>
                      {enrichedSchedule.filter((r) => r.type !== 'fp').map((row) => {
                        const isCollapsed = !desktopExpandedStints[row.id];
                        const nextStintLabel = `Stint ${String((row.stintNum || 0) + 1).padStart(2, '0')}`;
                        const isStintDone = stintMode === 'race' && Boolean(completedItems[row.id]);
                        const isPitDone = stintMode === 'race' && Boolean(completedItems[`pit_${row.stintNum}`]);
                        const driverPal = row.type === 'race' ? driverColorMap[row.driver] : null;
                        const rowLeftBorderClass =
                          row.type === 'race' && driverPal
                            ? driverPal.leftBorder
                            : stintMode === 'planning'
                              ? row.type === 'fp'
                                ? 'border-l-sky-400'
                                : row.type === 'qualy'
                                  ? 'border-l-indigo-400'
                                  : 'border-l-cyan-400'
                              : row.type === 'fp'
                                ? 'border-l-sky-400'
                                : row.type === 'qualy'
                                  ? 'border-l-[#eab308]'
                                  : 'border-l-[#22c55e]';
                        const rowAccentClass =
                          stintMode === 'planning'
                            ? row.type === 'fp'
                              ? 'bg-[#17253a] hover:bg-[#1b2c45]'
                              : row.type === 'qualy'
                                ? 'bg-[#1d223d] hover:bg-[#23294a]'
                                : 'bg-[#1a2938] hover:bg-[#1f3142]'
                            : row.type === 'fp'
                              ? 'bg-[#17253a] hover:bg-[#1b2c45]'
                              : row.type === 'qualy'
                                ? 'bg-[#26231a] hover:bg-[#2e2a1e]'
                                : 'bg-[#182925] hover:bg-[#1d322c]';
                        const labelBadgeClass =
                          stintMode === 'planning'
                            ? row.type === 'fp'
                              ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                              : row.type === 'qualy'
                                ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40'
                                : 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                            : row.type === 'fp'
                              ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                              : row.type === 'qualy'
                                ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                                : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
                        return (
                          <React.Fragment key={row.id}>
                            {row.type === 'fp' ? (
                              <tr className={`transition-colors ${rowAccentClass}`}>
                                <td colSpan={stintMode === 'race' ? 7 : 6} className="rounded-xl border border-l-4 border-[#334155] border-l-sky-400 px-3 py-1.5">
                                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                    <span className="inline-block w-5 shrink-0" aria-hidden="true" />
                                    <span className="inline-flex h-2 w-2 rounded-full bg-sky-400" />
                                    <span className={`rounded border px-1.5 py-0.5 text-[11px] font-bold ${labelBadgeClass}`}>
                                      {row.label}
                                    </span>
                                    <span className="font-mono tabular-nums text-[11px] text-slate-400">
                                      {formatMinutesToHHMM(row.startMin)}-{formatMinutesToHHMM(row.endMin)}
                                    </span>
                                    <span className="text-slate-600">•</span>
                                    <span className="font-mono text-[11px] text-slate-300">
                                      {Math.round(row.durationMin)} min ({row.laps}v)
                                    </span>
                                  </div>
                                </td>
                              </tr>
                            ) : (
                              <>
                                {isCollapsed ? (
                                  <tr
                                    onClick={(e) => {
                                      if (e.target.closest('input, select, button')) return;
                                      toggleDesktopStintCollapse(row.id);
                                    }}
                                    style={isStintDone ? CHECKERED_BG_STYLE : undefined}
                                    className={`transition-colors cursor-pointer ${rowAccentClass} ${isStintDone ? 'opacity-85' : ''}`}
                                  >
                                    <td
                                      colSpan={stintMode === 'race' ? 6 : 7}
                                      className={`rounded-l-xl border-y border-l-4 border-y-[#334155]/90 ${rowLeftBorderClass} ${stintMode === 'race' ? '' : 'rounded-r-xl border-r border-r-[#334155]/90'
                                        } px-3 py-2`}
                                    >
                                      <div className="grid grid-cols-[1fr_auto_auto] items-center gap-3">
                                        <div className="flex flex-wrap items-center gap-3 text-xs min-w-0">
                                          <div className="relative inline-block shrink-0 mr-1 mb-0.5">
                                            <DriverAvatar90s driver={row.driver} size={40} />
                                            {row.driver && row.driver !== 'ND' && (
                                              <div className="pointer-events-none absolute -top-1 -right-2 flex flex-col items-center gap-0.5 rounded bg-[#0f172a]/85 p-0.5 border border-slate-700/80 shadow">
                                                <span className="text-[9px] leading-none">🇧🇷</span>
                                                {DRIVER_STATE_MAP[row.driver] && (
                                                  <BrazilStateFlagSvg
                                                    stateCode={DRIVER_STATE_MAP[row.driver].code}
                                                    width={14}
                                                    height={9}
                                                  />
                                                )}
                                              </div>
                                            )}
                                            {getDriverTla(row.driver) && (
                                              <span className="pointer-events-none absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded-[3px] border border-amber-400/55 bg-[#09101c]/95 px-1.5 py-[1px] font-mono text-[8.5px] font-black leading-none tracking-[0.14em] text-[#facc15] shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                                                {getDriverTla(row.driver)}
                                              </span>
                                            )}
                                          </div>
                                          <span
                                            className={`inline-flex h-2.5 w-2.5 rounded-full ${row.type === 'fp'
                                              ? 'bg-sky-400'
                                              : row.type === 'qualy'
                                                ? 'bg-[#eab308]'
                                                : 'bg-[#22c55e]'
                                              }`}
                                          />
                                          <span className={`rounded border px-2 py-0.5 text-xs font-extrabold uppercase tracking-wide ${labelBadgeClass}`}>
                                            {row.label}
                                          </span>
                                          <span className="font-mono tabular-nums text-sm font-extrabold text-white">
                                            {formatMinutesToHHMM(row.startMin)} → {formatMinutesToHHMM(row.endMin)}
                                          </span>
                                          <span className="h-4 w-px bg-[#334155]" />
                                          <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-slate-200">
                                            <Clock className="h-3.5 w-3.5 shrink-0 text-[#eab308]" />
                                            <span>{row.durationMin.toFixed(1)} min</span>
                                            <span className="text-slate-500">•</span>
                                            <span className="text-white">{row.laps}v</span>
                                          </span>
                                          {row.type === 'race' && row.startLap !== undefined && (
                                            <span className="inline-flex items-center gap-1 font-mono text-xs font-extrabold text-amber-300">
                                              <svg viewBox="0 0 18 14" className="h-3 w-3.5 shrink-0 rounded-[2px] border border-slate-500/70" aria-hidden="true">
                                                <rect x="0" y="0" width="4.5" height="4.66" fill="#fff" />
                                                <rect x="4.5" y="0" width="4.5" height="4.66" fill="#0f172a" />
                                                <rect x="9" y="0" width="4.5" height="4.66" fill="#fff" />
                                                <rect x="13.5" y="0" width="4.5" height="4.66" fill="#0f172a" />
                                                <rect x="0" y="4.66" width="4.5" height="4.66" fill="#0f172a" />
                                                <rect x="4.5" y="4.66" width="4.5" height="4.66" fill="#fff" />
                                                <rect x="9" y="4.66" width="4.5" height="4.66" fill="#0f172a" />
                                                <rect x="13.5" y="4.66" width="4.5" height="4.66" fill="#fff" />
                                                <rect x="0" y="9.32" width="4.5" height="4.68" fill="#fff" />
                                                <rect x="4.5" y="9.32" width="4.5" height="4.68" fill="#0f172a" />
                                                <rect x="9" y="9.32" width="4.5" height="4.68" fill="#fff" />
                                                <rect x="13.5" y="9.32" width="4.5" height="4.68" fill="#0f172a" />
                                              </svg>
                                              <span>V{row.startLap}–{row.endLap}</span>
                                            </span>
                                          )}
                                        </div>
                                        <div className="flex justify-center">
                                          {stintMode === 'planning' && row.type === 'race' && row.saveLaps > 0 && (
                                            <span
                                              className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-0.5 font-mono text-[11px] font-extrabold whitespace-nowrap ${row.saveLaps === 2
                                                  ? 'border-amber-400/60 bg-amber-500/20 text-amber-300'
                                                  : 'border-emerald-400/60 bg-emerald-500/20 text-emerald-300'
                                                }`}
                                            >
                                              🌿 Salvando +{row.saveLaps}v
                                              <span className="font-normal text-slate-200">
                                                ({row.saveTargetFuelL.toFixed(2)} L/v
                                                {!telemetry.isElms && row.saveTargetEnergyPct
                                                  ? ` • ${row.saveTargetEnergyPct.toFixed(2)}%/v`
                                                  : ''}
                                                )
                                              </span>
                                            </span>
                                          )}
                                        </div>
                                        <div className="inline-flex items-center justify-end gap-1.5 text-xs font-bold text-amber-300">
                                          <span className="truncate">{row.driver}</span>
                                          <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                                        </div>
                                      </div>
                                    </td>
                                    {stintMode === 'race' && (
                                      <td className="w-4 p-0 rounded-r-xl border-y border-r border-[#334155]/90 overflow-hidden">
                                        <div className="flex h-full min-h-[44px] items-stretch">
                                          <CheckeredStripButton
                                            done={isStintDone}
                                            onToggle={() => toggleCompletedItem(row.id)}
                                          />
                                        </div>
                                      </td>
                                    )}
                                  </tr>
                                ) : (
                                  <tr
                                    onClick={(e) => {
                                      if (e.target.closest('input, select, button')) return;
                                      toggleDesktopStintCollapse(row.id);
                                    }}
                                    style={isStintDone ? CHECKERED_BG_STYLE : undefined}
                                    className={`transition-colors cursor-pointer ${rowAccentClass} ${isStintDone ? 'opacity-85' : ''}`}
                                  >
                                    {/* 1. PILOTO (Avatar + Bandeiras + Seletor) */}
                                    <td className={`rounded-l-xl border-y border-l-4 border-y-[#334155]/90 ${rowLeftBorderClass} px-3 py-2.5 text-center align-middle whitespace-nowrap`}>
                                      {row.type === 'fp' ? (
                                        <span className="inline-flex items-center rounded border border-[#334155] bg-[#0f172a]/60 px-2.5 py-1 text-[11px] text-slate-400">
                                          Sessão Livre
                                        </span>
                                      ) : (
                                        <div className="mx-auto flex flex-col items-center gap-1.5">
                                          <div className="relative inline-block">
                                            <DriverAvatar90s driver={row.driver} size={52} />
                                            {row.driver && row.driver !== 'ND' && (
                                              <div className="pointer-events-none absolute -top-1 -right-2.5 flex flex-col items-center gap-0.5 rounded bg-[#0f172a]/85 p-0.5 border border-slate-700/80 shadow">
                                                <span className="text-[11px] leading-none">🇧🇷</span>
                                                {DRIVER_STATE_MAP[row.driver] && (
                                                  <BrazilStateFlagSvg
                                                    stateCode={DRIVER_STATE_MAP[row.driver].code}
                                                    width={16}
                                                    height={11}
                                                  />
                                                )}
                                              </div>
                                            )}
                                          </div>
                                          <select
                                            value={row.driver}
                                            onChange={(e) => {
                                              if (row.type === 'race') {
                                                updateRaceStint(row.stintNum, 'driver', e.target.value);
                                              } else {
                                                updatePreSession(row.type, 'driver', e.target.value);
                                              }
                                            }}
                                            className="w-[132px] rounded-md border border-[#334155] bg-[#0f172a] px-2 py-1 text-[11px] font-semibold text-slate-100 focus:border-[#eab308] focus:outline-none cursor-pointer"
                                          >
                                            {getSelectableDriversForRow(row.driver).map((d) => {
                                              const allowed = canAssignDriver(row.id, d);
                                              return (
                                                <option key={d} value={d} disabled={!allowed}>
                                                  {d}{!allowed ? ' (limite 6)' : ''}
                                                </option>
                                              );
                                            })}
                                          </select>
                                        </div>
                                      )}
                                    </td>

                                    {/* 2. STINT + HORÁRIO */}
                                    <td className="border-y border-[#334155]/90 px-2.5 py-2.5 whitespace-nowrap align-middle">
                                      <div className="flex flex-col items-start justify-center gap-2">
                                        <div className="flex items-center gap-2">
                                          <span
                                            className={`inline-flex h-2.5 w-2.5 rounded-full ${row.type === 'fp'
                                              ? 'bg-sky-400'
                                              : row.type === 'qualy'
                                                ? 'bg-[#eab308]'
                                                : 'bg-[#22c55e]'
                                              }`}
                                          />
                                          <span className={`rounded-md border px-2.5 py-0.5 text-xs font-extrabold uppercase tracking-wider ${labelBadgeClass}`}>
                                            {row.label}
                                          </span>
                                        </div>
                                        <div className="font-mono tabular-nums text-base xl:text-lg font-extrabold text-white tracking-tight">
                                          {formatMinutesToHHMM(row.startMin)} → {formatMinutesToHHMM(row.endMin)}
                                        </div>
                                      </div>
                                    </td>

                                    {/* 3. DURAÇÃO */}
                                    <td className="border-y border-[#334155]/90 px-2.5 py-2.5 whitespace-nowrap font-mono tabular-nums text-center align-middle">
                                      <div className="mx-auto flex flex-col items-center justify-center border-l border-[#334155]/70 pl-3">
                                        <div className="mb-1 font-sans text-[9.5px] font-bold uppercase tracking-wider text-slate-400">
                                          Duração
                                        </div>
                                        {row.type === 'fp' ? (
                                          <div className="inline-flex items-center gap-1">
                                            <input
                                              type="number"
                                              min="0"
                                              value={params.fpDurationMin}
                                              onChange={(e) =>
                                                handleParamChange(
                                                  'fpDurationMin',
                                                  Math.max(0, Number(e.target.value) || 0)
                                                )
                                              }
                                              className="w-14 rounded border border-[#334155] bg-[#0f172a] px-1.5 py-1 text-xs text-slate-100 focus:border-[#eab308] focus:outline-none"
                                            />
                                            <span className="text-slate-400">min</span>
                                          </div>
                                        ) : row.type === 'qualy' ? (
                                          <div className="inline-flex items-center gap-1">
                                            <input
                                              type="number"
                                              min="0"
                                              value={params.qualyDurationMin}
                                              onChange={(e) =>
                                                handleParamChange(
                                                  'qualyDurationMin',
                                                  Math.max(0, Number(e.target.value) || 0)
                                                )
                                              }
                                              className="w-14 rounded border border-[#334155] bg-[#0f172a] px-1.5 py-1 text-xs text-slate-100 focus:border-[#eab308] focus:outline-none"
                                            />
                                            <span className="text-slate-400">min</span>
                                          </div>
                                        ) : (
                                          <>
                                            <div className="inline-flex items-center justify-center gap-1.5 text-base xl:text-lg font-extrabold text-amber-300 tracking-tight">
                                              <Clock className="h-4 w-4 shrink-0 text-[#eab308]" />
                                              <span>{row.durationMin.toFixed(1)} min</span>
                                            </div>
                                            <div className="mt-1 text-[10px] font-semibold text-slate-400">
                                              MÉD: {params.lapTimeStr}
                                            </div>
                                          </>
                                        )}
                                      </div>
                                    </td>

                                    {/* 4. VOLTAS */}
                                    <td className="border-y border-[#334155]/90 px-2.5 py-2.5 whitespace-nowrap font-mono tabular-nums text-slate-200 text-center align-middle">
                                      <div className="mx-auto flex flex-col items-center justify-center border-l border-[#334155]/70 pl-3">
                                        <div className="mb-1 font-sans text-[9.5px] font-bold uppercase tracking-wider text-slate-400">
                                          Voltas
                                        </div>
                                        {stintMode === 'race' && row.type === 'race' ? (
                                          <div className="inline-flex flex-col items-center gap-1">
                                            <div className="inline-flex items-center gap-1">
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  updateRaceStint(
                                                    row.stintNum,
                                                    'lapsOverride',
                                                    Math.max(1, (row.laps || 1) - 1)
                                                  )
                                                }
                                                className="flex h-6 w-6 items-center justify-center rounded border border-[#334155] bg-[#0f172a] text-xs font-extrabold text-slate-200 hover:border-amber-500/60 hover:text-amber-300 active:scale-95 cursor-pointer"
                                                title="Diminuir 1 volta"
                                              >
                                                -
                                              </button>
                                              <FreeNumericInput
                                                min={1}
                                                allowDecimal={false}
                                                value={row.laps}
                                                onCommit={(val) =>
                                                  updateRaceStint(
                                                    row.stintNum,
                                                    'lapsOverride',
                                                    Math.max(1, Math.round(Number(val) || 1))
                                                  )
                                                }
                                                className="w-12 rounded border border-[#334155] bg-[#0f172a] px-1 py-0.5 text-center text-base font-extrabold text-white focus:border-[#eab308] focus:outline-none cursor-pointer"
                                              />
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  updateRaceStint(
                                                    row.stintNum,
                                                    'lapsOverride',
                                                    Math.max(1, (row.laps || 1) + 1)
                                                  )
                                                }
                                                className="flex h-6 w-6 items-center justify-center rounded border border-[#334155] bg-[#0f172a] text-xs font-extrabold text-slate-200 hover:border-emerald-500/60 hover:text-emerald-300 active:scale-95 cursor-pointer"
                                                title="Aumentar 1 volta"
                                              >
                                                +
                                              </button>
                                              <span className="text-base font-bold text-slate-300">v</span>
                                              {row.isDurationOverridden && (
                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    updateRaceStint(row.stintNum, 'lapsOverride', null);
                                                    updateRaceStint(row.stintNum, 'durationMinOverride', null);
                                                  }}
                                                  className="text-[10px] text-amber-300 underline cursor-pointer"
                                                  title="Restaurar voltas automáticas"
                                                >
                                                  auto
                                                </button>
                                              )}
                                            </div>
                                            {row.startLap !== undefined && (
                                              <div className="inline-flex items-center justify-center gap-1.5 text-xs font-extrabold tracking-tight text-amber-300">
                                                <svg viewBox="0 0 18 14" className="h-3 w-3.5 shrink-0 rounded-[2px] border border-slate-500/70" aria-hidden="true">
                                                  <rect x="0" y="0" width="4.5" height="4.66" fill="#fff" />
                                                  <rect x="4.5" y="0" width="4.5" height="4.66" fill="#0f172a" />
                                                  <rect x="9" y="0" width="4.5" height="4.66" fill="#fff" />
                                                  <rect x="13.5" y="0" width="4.5" height="4.66" fill="#0f172a" />
                                                  <rect x="0" y="4.66" width="4.5" height="4.66" fill="#0f172a" />
                                                  <rect x="4.5" y="4.66" width="4.5" height="4.66" fill="#fff" />
                                                  <rect x="9" y="4.66" width="4.5" height="4.66" fill="#0f172a" />
                                                  <rect x="13.5" y="4.66" width="4.5" height="4.66" fill="#fff" />
                                                  <rect x="0" y="9.32" width="4.5" height="4.68" fill="#fff" />
                                                  <rect x="4.5" y="9.32" width="4.5" height="4.68" fill="#0f172a" />
                                                  <rect x="9" y="9.32" width="4.5" height="4.68" fill="#fff" />
                                                  <rect x="13.5" y="9.32" width="4.5" height="4.68" fill="#0f172a" />
                                                </svg>
                                                <span>V{row.startLap}–V{row.endLap}</span>
                                              </div>
                                            )}
                                          </div>
                                        ) : (
                                          <div className="flex flex-col items-center justify-center gap-1">
                                            <div className="text-base xl:text-lg font-extrabold text-white tracking-tight">{row.laps}v</div>
                                            {row.type === 'race' && row.startLap !== undefined && (
                                              <div className="inline-flex items-center justify-center gap-1.5 text-xs font-extrabold tracking-tight text-amber-300">
                                                <svg viewBox="0 0 18 14" className="h-3 w-3.5 shrink-0 rounded-[2px] border border-slate-500/70" aria-hidden="true">
                                                  <rect x="0" y="0" width="4.5" height="4.66" fill="#fff" />
                                                  <rect x="4.5" y="0" width="4.5" height="4.66" fill="#0f172a" />
                                                  <rect x="9" y="0" width="4.5" height="4.66" fill="#fff" />
                                                  <rect x="13.5" y="0" width="4.5" height="4.66" fill="#0f172a" />
                                                  <rect x="0" y="4.66" width="4.5" height="4.66" fill="#0f172a" />
                                                  <rect x="4.5" y="4.66" width="4.5" height="4.66" fill="#fff" />
                                                  <rect x="9" y="4.66" width="4.5" height="4.66" fill="#0f172a" />
                                                  <rect x="13.5" y="4.66" width="4.5" height="4.66" fill="#fff" />
                                                  <rect x="0" y="9.32" width="4.5" height="4.68" fill="#fff" />
                                                  <rect x="4.5" y="9.32" width="4.5" height="4.68" fill="#0f172a" />
                                                  <rect x="9" y="9.32" width="4.5" height="4.68" fill="#fff" />
                                                  <rect x="13.5" y="9.32" width="4.5" height="4.68" fill="#0f172a" />
                                                </svg>
                                                <span>V{row.startLap}–V{row.endLap}</span>
                                              </div>
                                            )}
                                          </div>
                                        )}
                                      </div>
                                    </td>

                                    {/* 5. SALVAR VOLTA (Somente Modo Plano) */}
                                    {stintMode === 'planning' && (
                                      <td className="border-y border-[#334155]/90 px-2.5 py-2.5 whitespace-nowrap text-center align-middle">
                                        {row.type === 'race' ? (
                                          <div className="mx-auto flex flex-col items-center justify-center gap-1.5 border-l border-[#334155]/70 pl-3">
                                            <div className="font-sans text-[9.5px] font-bold uppercase tracking-wider text-slate-400">
                                              Salvar Volta
                                            </div>
                                            <div className="inline-flex items-center rounded-lg border border-[#334155] bg-[#020617] p-0.5 text-[11px] font-extrabold">
                                              {[
                                                { val: 0, label: 'ND' },
                                                { val: 1, label: '+1v' },
                                                { val: 2, label: '+2v' },
                                              ].map((opt) => {
                                                const isSelected = (row.saveLaps || 0) === opt.val;
                                                return (
                                                  <button
                                                    key={`dc-save-opt-${row.stintNum}-${opt.val}`}
                                                    type="button"
                                                    onClick={(e) => {
                                                      e.stopPropagation();
                                                      setStintSaveLaps(row.stintNum, opt.val);
                                                    }}
                                                    className={`rounded-md px-2 py-1 transition-all cursor-pointer active:scale-95 ${isSelected
                                                        ? opt.val === 2
                                                          ? 'bg-amber-500/25 text-amber-300 border border-amber-400/60'
                                                          : opt.val === 1
                                                            ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/60'
                                                            : 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/50'
                                                        : 'text-slate-400 hover:text-slate-200 border border-transparent'
                                                      }`}
                                                  >
                                                    {opt.label}
                                                  </button>
                                                );
                                              })}
                                            </div>
                                            {row.saveLaps > 0 && (
                                              <span className="font-mono text-[9.5px] font-semibold text-emerald-300/95">
                                                Meta: {row.saveTargetFuelL.toFixed(2)} L/v
                                                {!telemetry.isElms && row.saveTargetEnergyPct
                                                  ? ` • ${row.saveTargetEnergyPct.toFixed(2)}%/v`
                                                  : ''}
                                              </span>
                                            )}
                                          </div>
                                        ) : (
                                          <span className="text-[11px] text-slate-600">—</span>
                                        )}
                                      </td>
                                    )}

                                    {/* 6. PNEUS INÍCIO */}
                                    <td className="border-y border-[#334155]/90 px-2 py-2.5 whitespace-nowrap align-middle">
                                      <div className="mb-1.5 text-center text-[9.5px] font-bold uppercase tracking-wider text-slate-400">
                                        Pneus Início
                                      </div>
                                      {row.type === 'fp' ? (
                                        <div className="flex justify-center">
                                          <span className="inline-flex items-center rounded border border-[#334155] bg-[#0f172a]/60 px-2.5 py-1 text-[11px] text-slate-400">
                                            Sem desgaste
                                          </span>
                                        </div>
                                      ) : (
                                        <div className="relative mx-auto flex flex-col items-center gap-1">
                                          <svg viewBox="0 0 60 80" className="pointer-events-none absolute inset-0 m-auto h-16 w-12 text-slate-300 opacity-15" fill="currentColor" aria-hidden="true">
                                            <rect x="16" y="8" width="28" height="64" rx="10" />
                                            <rect x="6" y="14" width="8" height="16" rx="3" />
                                            <rect x="46" y="14" width="8" height="16" rx="3" />
                                            <rect x="6" y="50" width="8" height="16" rx="3" />
                                            <rect x="46" y="50" width="8" height="16" rx="3" />
                                          </svg>
                                          <div className="relative z-10 mx-auto grid w-[196px] grid-cols-2 gap-1.5">
                                            {TIRE_CORNERS.map(({ key }) => {
                                              const tireMeta = row.startTireMeta?.[key];
                                              return (
                                                <StartTireToggleButton
                                                  key={`start-${key}`}
                                                  corner={key}
                                                  tireMeta={tireMeta}
                                                  stintMode={stintMode}
                                                  onToggle={() => setTirePitModalRowId(row.id)}
                                                />
                                              );
                                            })}
                                          </div>
                                        </div>
                                      )}
                                    </td>

                                    {/* 7. PNEUS FIM */}
                                    <td className={`border-y border-[#334155]/90 px-3 py-2.5 whitespace-nowrap align-middle ${stintMode === 'race' ? '' : 'rounded-r-xl border-r border-r-[#334155]/90'}`}>
                                      <div className="mb-1.5 text-center text-[9.5px] font-bold uppercase tracking-wider text-slate-400">
                                        Pneus Fim
                                      </div>
                                      {stintMode === 'planning' ? (
                                        <div className="relative mx-auto w-[196px]">
                                          <svg viewBox="0 0 60 80" className="pointer-events-none absolute inset-0 m-auto h-16 w-12 text-slate-300 opacity-15" fill="currentColor" aria-hidden="true">
                                            <rect x="16" y="8" width="28" height="64" rx="10" />
                                            <rect x="6" y="14" width="8" height="16" rx="3" />
                                            <rect x="46" y="14" width="8" height="16" rx="3" />
                                            <rect x="6" y="50" width="8" height="16" rx="3" />
                                            <rect x="46" y="50" width="8" height="16" rx="3" />
                                          </svg>
                                          <div className="relative z-10 grid grid-cols-2 gap-1.5">
                                            {TIRE_CORNERS.map(({ key }) => {
                                              const estPct = row.endTireMeta?.[key]?.pct ?? 100;
                                              const isWet = Boolean(row.endTireMeta?.[key]?.isWet);
                                              return (
                                                <div
                                                  key={`plan-end-${key}`}
                                                  title={`Estimativa ${key} ao fim do stint (${row.laps}v)`}
                                                  className={`flex flex-col items-center justify-center rounded-md border px-2 py-1.5 font-mono text-xs font-semibold ${getTireBadgeClasses(
                                                    estPct
                                                  )}`}
                                                >
                                                  <span className="text-[10px] uppercase tracking-wider opacity-90 leading-none">
                                                    {key} {isWet ? '💧' : ''}
                                                  </span>
                                                  <span className="tabular-nums leading-tight mt-1 text-[11px] font-bold">
                                                    ~{estPct}%
                                                  </span>
                                                </div>
                                              );
                                            })}
                                          </div>
                                        </div>
                                      ) : row.type === 'fp' ? (
                                        <div className="flex justify-center">
                                          <span className="inline-flex items-center rounded border border-[#334155] bg-[#0f172a]/60 px-2.5 py-1 text-[11px] text-slate-400">
                                            Sem desgaste
                                          </span>
                                        </div>
                                      ) : !row.tiresEndEnabled ? (
                                        <div className="mx-auto flex w-[196px] justify-center">
                                          <button
                                            type="button"
                                            onClick={() => {
                                              if (row.type === 'race') {
                                                updateRaceStint(row.stintNum, 'tiresEndEnabled', true);
                                              } else {
                                                updatePreSession(row.type, 'tiresEndEnabled', true);
                                              }
                                              setTiresEndModalTarget({
                                                type: row.type,
                                                stintNum: row.stintNum,
                                                label: row.label,
                                              });
                                            }}
                                            className="inline-flex items-center gap-1 rounded-md border border-dashed border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-amber-300 transition-colors hover:border-amber-400 hover:bg-amber-500/20 cursor-pointer"
                                          >
                                            + Registrar Pneus
                                          </button>
                                        </div>
                                      ) : (
                                        <div className="mx-auto flex flex-col items-center gap-1">
                                          <button
                                            type="button"
                                            onClick={() => {
                                              if (row.type === 'race') {
                                                updateRaceStint(row.stintNum, 'tiresEndEnabled', false);
                                              } else {
                                                updatePreSession(row.type, 'tiresEndEnabled', false);
                                              }
                                            }}
                                            className="inline-flex items-center gap-1 rounded border border-slate-600/70 bg-slate-800/80 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-slate-300 transition-colors hover:border-red-500/50 hover:bg-red-500/10 hover:text-red-300 cursor-pointer"
                                          >
                                            × Desregistrar
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setTiresEndModalTarget({
                                                type: row.type,
                                                stintNum: row.stintNum,
                                                label: row.label,
                                              })
                                            }
                                            title="Clique para editar os 4 pneus"
                                            className="grid w-[196px] grid-cols-2 gap-1.5 cursor-pointer"
                                          >
                                            {TIRE_CORNERS.map(({ key }) => {
                                              const val = Math.min(100, Math.max(0, Number(row.tiresEnd[key]) || 0));
                                              return (
                                                <div
                                                  key={`end-${key}`}
                                                  className={`flex flex-col items-center justify-center rounded-md border px-2 py-1.5 text-xs font-mono font-semibold ${getTireBadgeClasses(
                                                    val
                                                  )}`}
                                                >
                                                  <span className="text-[10px] uppercase tracking-wider opacity-90 leading-none">
                                                    {key} {row.endTireMeta?.[key]?.tireId || ''}
                                                  </span>
                                                  <span className="tabular-nums leading-tight mt-1 text-[11px] font-bold">
                                                    {val}%
                                                  </span>
                                                </div>
                                              );
                                            })}
                                          </button>
                                        </div>
                                      )}
                                    </td>
                                    {stintMode === 'race' && (
                                      <td className="w-4 p-0 rounded-r-xl border-y border-r border-[#334155]/90 overflow-hidden">
                                        <div className="flex h-full min-h-[44px] items-stretch">
                                          <CheckeredStripButton
                                            done={isStintDone}
                                            onToggle={() => toggleCompletedItem(row.id)}
                                          />
                                        </div>
                                      </td>
                                    )}
                                  </tr>
                                )}

                                {row.type === 'race' && !row.isLastStint && (() => {
                                  const pitTireCount = getTireCountForScenario(row.pitScenario);
                                  const nextRaceRow = enrichedSchedule.find(
                                    (r) => r.type === 'race' && r.stintNum === row.stintNum + 1
                                  );
                                  const usedPitTireCount = TIRE_CORNERS.filter(
                                    ({ key }) => nextRaceRow?.startTireMeta?.[key]?.mode === 'used'
                                  ).length;
                                  const tireLabelText =
                                    pitTireCount <= 0
                                      ? 'Manter'
                                      : usedPitTireCount === pitTireCount
                                        ? `${pitTireCount} Troca${pitTireCount > 1 ? 's' : ''} (Usado${pitTireCount > 1 ? 's' : ''})`
                                        : usedPitTireCount > 0
                                          ? `${pitTireCount} Trocas (${usedPitTireCount} Usado${usedPitTireCount > 1 ? 's' : ''})`
                                          : `${pitTireCount} Troca${pitTireCount > 1 ? 's' : ''}`;
                                  return (
                                    <tr>
                                      <td colSpan={stintMode === 'race' ? 7 : 7} className="p-0">
                                        <div className="relative flex w-full items-center pl-6">
                                          <div
                                            className={`pointer-events-none absolute left-2.5 top-0 bottom-0 w-px ${stintMode === 'planning' ? 'bg-indigo-500/35' : 'bg-amber-500/35'
                                              }`}
                                          />
                                          <span
                                            className={`pointer-events-none absolute left-[7px] top-1/2 -translate-y-1/2 h-2 w-2 rounded-full ${stintMode === 'planning' ? 'bg-indigo-400' : 'bg-[#eab308]'
                                              }`}
                                          />
                                          <div
                                            style={isPitDone ? CHECKERED_BG_STYLE : undefined}
                                            className={`relative flex w-full items-stretch rounded-xl border transition-all ${stintMode === 'planning'
                                              ? 'border-indigo-500/45 bg-gradient-to-r from-[#161932] via-[#151828] to-[#131722]'
                                              : 'border-amber-500/45 bg-gradient-to-r from-[#271b0d] via-[#1c1610] to-[#171821]'
                                              } ${isPitDone ? 'opacity-85' : ''}`}
                                          >
                                            <div className="flex flex-1 flex-wrap items-center justify-between gap-3 px-3.5 py-2.5">
                                              {/* Left: Icon + Pit Stop Title + Subtitle */}
                                              <div className="flex items-center gap-2.5 shrink-0">
                                                <div
                                                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${stintMode === 'planning'
                                                      ? 'border-indigo-400/40 bg-indigo-500/20 text-indigo-300'
                                                      : 'border-amber-400/40 bg-amber-500/20 text-[#eab308]'
                                                    }`}
                                                >
                                                  <Wrench className="h-4 w-4" />
                                                </div>
                                                <div className="leading-tight">
                                                  <div className="text-xs font-extrabold uppercase tracking-wider text-white whitespace-nowrap">
                                                    Pit Stop {String(row.stintNum).padStart(2, '0')}
                                                  </div>
                                                  <div className="text-[11px] text-slate-400 whitespace-nowrap">
                                                    {isPitDone ? 'Parada Concluída • ' : ''}Voltas {row.endLap} → {row.endLap + 1}
                                                  </div>
                                                </div>
                                              </div>

                                              {/* Center: Tempo, Pneus, Combustível, Energia, Piloto */}
                                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-mono">
                                                {stintMode === 'race' ? (
                                                  <span className="inline-flex items-center gap-1.5 text-amber-300 whitespace-nowrap">
                                                    <Clock className="h-3.5 w-3.5 shrink-0 text-[#eab308]" />
                                                    <span className="font-sans text-slate-300">Tempo:</span>
                                                    <FreeNumericInput
                                                      min={0}
                                                      allowDecimal={true}
                                                      value={Number(row.pitStationarySec.toFixed(1))}
                                                      onCommit={(val) =>
                                                        updateRaceStint(row.stintNum, 'pitTotalSecOverride', val)
                                                      }
                                                      className={`w-14 rounded border px-1.5 py-0.5 text-center text-xs font-mono tabular-nums focus:outline-none ${row.isPitOverridden
                                                        ? 'border-amber-400 bg-amber-500/15 text-amber-200 font-extrabold'
                                                        : 'border-[#334155] bg-[#1e293b] text-white font-bold'
                                                        }`}
                                                    />
                                                    <span>s</span>
                                                    <span className="text-[11px] text-amber-300/90">(+{row.pitlaneLossSec}s)</span>
                                                    {row.isPitOverridden && (
                                                      <button
                                                        type="button"
                                                        onClick={() =>
                                                          updateRaceStint(row.stintNum, 'pitTotalSecOverride', null)
                                                        }
                                                        className="rounded border border-slate-600 px-1 py-0.5 text-[9px] text-slate-300 hover:text-white cursor-pointer"
                                                        title="Voltar ao cálculo automático"
                                                      >
                                                        auto
                                                      </button>
                                                    )}
                                                  </span>
                                                ) : (
                                                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                                                    <Clock className="h-3.5 w-3.5 shrink-0 text-[#eab308]" />
                                                    <span className="font-sans text-slate-300">Tempo:</span>
                                                    <strong className="text-white">{row.pitStationarySec.toFixed(1)}s</strong>
                                                    <span className="text-amber-300">(+{row.pitlaneLossSec}s)</span>
                                                  </span>
                                                )}

                                                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                                                  <Disc className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                                                  <span className="font-sans text-slate-300">Pneus:</span>
                                                  <strong className={usedPitTireCount > 0 ? 'text-amber-300' : 'text-white'}>
                                                    {tireLabelText}
                                                  </strong>
                                                  {pitTireCount > 0 && (
                                                    <span className="inline-flex items-center gap-0.5">
                                                      {Array.from({ length: pitTireCount }).map((_, ti) => (
                                                        <Disc
                                                          key={`d-pt-${ti}`}
                                                          className={`h-3 w-3 ${ti < usedPitTireCount ? 'text-amber-400' : 'text-[#22c55e]'}`}
                                                        />
                                                      ))}
                                                    </span>
                                                  )}
                                                </span>

                                                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                                                  <Fuel className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                                                  <span className="font-sans text-slate-300">Combustível:</span>
                                                  <strong className="text-white">{Math.round(row.deltaLiters || 0)}L</strong>
                                                </span>

                                                {!telemetry.isElms && (
                                                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                                                    <Zap className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                                                    <span className="font-sans text-slate-300">Energia:</span>
                                                    <strong className="text-white">{Math.round(row.deltaEnergyPct || 0)}%</strong>
                                                  </span>
                                                )}
                                              </div>

                                              {/* Right: Strategy Picker */}
                                              <PitScenarioPicker
                                                value={row.pitScenario}
                                                onChange={(val) => updateRaceStint(row.stintNum, 'pitScenario', val)}
                                                row={row}
                                                params={params}
                                                stintMode={stintMode}
                                              />
                                            </div>

                                            {stintMode === 'race' && (
                                              <CheckeredStripButton
                                                done={isPitDone}
                                                onToggle={() => toggleCompletedItem(`pit_${row.stintNum}`)}
                                                roundedClass="rounded-r-xl"
                                              />
                                            )}
                                          </div>
                                        </div>
                                      </td>
                                    </tr>
                                  );
                                })()}
                              </>
                            )
                            }
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {stintMode === 'planning' ? (
                  <div className="hidden md:flex justify-between gap-3 border-t border-[#334155] bg-slate-800/60 px-4 py-3">
                    <button
                      type="button"
                      onClick={handleClearPlanning}
                      className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2 text-xs font-bold uppercase tracking-wider text-red-300 transition-colors hover:bg-red-500/20 cursor-pointer"
                    >
                      Limpar Planejamento
                    </button>
                    <button
                      type="button"
                      onClick={handleExportPlanningToRace}
                      className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#22c55e] transition-colors hover:bg-emerald-500/25 cursor-pointer"
                    >
                      Exportar Planejamento para Corrida
                    </button>
                  </div>
                ) : (
                  <div className="hidden md:flex items-center justify-between gap-4 border-t border-[#334155] bg-slate-800/60 px-4 py-3">
                    <div className="flex items-center gap-2.5 rounded-lg border border-amber-500/30 bg-[#0f172a]/80 px-3 py-1.5">
                      <Trophy className="h-4 w-4 text-[#eab308]" />
                      <span className="text-xs font-bold text-slate-200">
                        Posição na Categoria ({selectedClassMeta.label}):
                      </span>
                      <span className="text-xs font-mono font-bold text-amber-300">P</span>
                      <FreeNumericInput
                        min={1}
                        allowDecimal={false}
                        placeholder="-"
                        value={activeCar.raceFinishPosition === 'DNF' ? '' : (activeCar.raceFinishPosition || '')}
                        onCommit={(val) => updateCarRaceFinishPosition(val)}
                        className="w-12 rounded-lg border border-[#334155] bg-[#1e293b] px-2 py-1 text-center font-mono text-sm font-extrabold text-amber-300 focus:border-[#eab308] focus:outline-none cursor-pointer"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateCarRaceFinishPosition(
                            activeCar.raceFinishPosition === 'DNF' ? null : 'DNF'
                          )
                        }
                        className={`rounded-lg border px-2 py-1 text-[11px] font-extrabold uppercase tracking-wider transition-colors cursor-pointer ${activeCar.raceFinishPosition === 'DNF'
                          ? 'border-red-500 bg-red-500/25 text-red-200'
                          : 'border-[#334155] bg-[#1e293b] text-slate-400 hover:border-red-500/50 hover:text-red-300'
                          }`}
                        title="Marcar corrida como DNF (não completou)"
                      >
                        DNF
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={handleClearRace}
                      className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2 text-xs font-bold uppercase tracking-wider text-red-300 transition-colors hover:bg-red-500/20 cursor-pointer"
                    >
                      Limpar Dados da Corrida
                    </button>
                  </div>
                )}

                {/* MOBILE CARDS (< md) */}
                <div className="space-y-2.5 p-2.5 bg-[#0f172a]/70 md:hidden">
                  {enrichedSchedule.filter((r) => r.type !== 'fp').map((row) => {
                    const isCollapsed = expandedStintId !== row.id;
                    const nextStintLabel = `Stint ${String((row.stintNum || 0) + 1).padStart(2, '0')}`;
                    const isStintDone = stintMode === 'race' && Boolean(completedItems[row.id]);
                    const isPitDone = stintMode === 'race' && Boolean(completedItems[`pit_${row.stintNum}`]);
                    const driverPal = row.type === 'race' ? driverColorMap[row.driver] : null;
                    const cardColorClass =
                      stintMode === 'planning'
                        ? row.type === 'fp'
                          ? 'border-sky-500/35 border-l-sky-400 bg-gradient-to-br from-sky-950/55 via-[#1e293b] to-[#172033]'
                          : row.type === 'qualy'
                            ? 'border-indigo-500/45 border-l-indigo-400 bg-gradient-to-br from-indigo-950/55 via-[#1e293b] to-[#172033]'
                            : `border-cyan-500/40 ${driverPal ? driverPal.leftBorder : 'border-l-cyan-400'} bg-gradient-to-br from-cyan-950/45 via-[#1e293b] to-[#172033]`
                        : row.type === 'fp'
                          ? 'border-sky-500/35 border-l-sky-400 bg-gradient-to-br from-sky-950/60 via-[#1e293b] to-[#172033]'
                          : row.type === 'qualy'
                            ? 'border-amber-500/45 border-l-[#eab308] bg-gradient-to-br from-amber-950/50 via-[#1e293b] to-[#172033]'
                            : `border-emerald-500/45 ${driverPal ? driverPal.leftBorder : 'border-l-[#22c55e]'} bg-gradient-to-br from-emerald-950/50 via-[#1e293b] to-[#172033]`;
                    const labelBadgeClass =
                      stintMode === 'planning'
                        ? row.type === 'fp'
                          ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                          : row.type === 'qualy'
                            ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40'
                            : 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                        : row.type === 'fp'
                          ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                          : row.type === 'qualy'
                            ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                            : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
                    return (
                      <React.Fragment key={row.id}>
                        {row.type === 'fp' ? (
                          <div className={`flex items-center justify-between gap-2 rounded-lg border border-l-4 px-3.5 py-1.5 text-[10px] ${cardColorClass}`}>
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="inline-block w-6 shrink-0" aria-hidden="true" />
                              <span className="inline-flex h-2.5 w-2.5 shrink-0 rounded-full bg-sky-400" />
                              <span className={`rounded border px-2 py-0.5 text-xs font-extrabold tracking-wide whitespace-nowrap ${labelBadgeClass}`}>
                                {row.label}
                              </span>
                            </div>
                            <span className="font-mono tabular-nums text-slate-300 shrink-0">
                              {formatMinutesToHHMM(row.startMin)}-{formatMinutesToHHMM(row.endMin)} • {Math.round(row.durationMin)}m ({row.laps}v)
                            </span>
                          </div>
                        ) : (
                          <div
                            onClick={(e) => {
                              if (e.target.closest('input, select, button')) return;
                              toggleStintCollapse(row.id);
                            }}
                            style={isStintDone ? CHECKERED_BG_STYLE : undefined}
                            className={`flex items-stretch overflow-hidden rounded-xl border border-l-4 shadow-md transition-all cursor-pointer ${cardColorClass} ${isStintDone ? 'opacity-85' : ''}`}
                          >
                            <div className="flex-1 min-w-0 p-2.5 space-y-3">
                              {isCollapsed ? (
                                <div className="flex items-center justify-between gap-2">
                                  {/* Left: Avatar + Flags */}
                                  <div className="flex items-center gap-2 min-w-0">
                                    {row.type !== 'fp' && (
                                      <div className="relative inline-flex shrink-0 mr-1 mb-1">
                                        <DriverAvatar90s driver={row.driver} size={44} />
                                        {row.driver && row.driver !== 'ND' && (
                                          <span className="pointer-events-none absolute -top-1 -right-2 flex flex-col items-center gap-0.5 rounded bg-[#0f172a]/90 p-0.5 border border-slate-700/80 shadow">
                                            <span className="text-[9px] leading-none">🇧🇷</span>
                                            {DRIVER_STATE_MAP[row.driver] && (
                                              <BrazilStateFlagSvg
                                                stateCode={DRIVER_STATE_MAP[row.driver].code}
                                                width={14}
                                                height={9}
                                              />
                                            )}
                                          </span>
                                        )}
                                        {getDriverTla(row.driver) && (
                                          <span className="pointer-events-none absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded-[3px] border border-amber-400/55 bg-[#09101c]/95 px-1.5 py-[1px] font-mono text-[8.5px] font-black leading-none tracking-[0.14em] text-[#facc15] shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                                            {getDriverTla(row.driver)}
                                          </span>
                                        )}
                                      </div>
                                    )}
                                    <div className="min-w-0 space-y-1">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className={`inline-block rounded-md border px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide whitespace-nowrap ${labelBadgeClass}`}>
                                          {row.label}
                                        </span>
                                        {stintMode === 'planning' && row.type === 'race' && row.saveLaps > 0 && (
                                          <span
                                            className={`inline-flex items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[10px] font-extrabold whitespace-nowrap ${row.saveLaps === 2
                                                ? 'border-amber-400/60 bg-amber-500/20 text-amber-300'
                                                : 'border-emerald-400/60 bg-emerald-500/20 text-emerald-300'
                                              }`}
                                          >
                                            🌿 +{row.saveLaps}v
                                          </span>
                                        )}
                                      </div>
                                      <div className="flex items-center gap-1.5 min-w-0">
                                        <span
                                          className={`inline-flex h-2 w-2 shrink-0 rounded-full ${row.type === 'fp'
                                            ? 'bg-sky-400'
                                            : row.type === 'qualy'
                                              ? 'bg-[#eab308]'
                                              : 'bg-[#22c55e]'
                                            }`}
                                        />
                                        <span className="truncate text-[13px] font-extrabold text-amber-300">
                                          {row.driver}
                                        </span>
                                      </div>
                                      <div className="flex items-center gap-1.5 font-mono tabular-nums text-[10.5px] whitespace-nowrap">
                                        <span className="font-bold text-white whitespace-nowrap">
                                          {formatMinutesToHHMM(row.startMin)} → {formatMinutesToHHMM(row.endMin)}
                                        </span>
                                        <span className="inline-flex items-center gap-1 rounded border border-slate-700/80 bg-[#0f172a]/80 px-1.5 py-0.5 text-[10px] text-slate-300 whitespace-nowrap">
                                          <Clock className="h-2.5 w-2.5 shrink-0 text-slate-400" />
                                          {row.durationMin.toFixed(1)} min
                                        </span>
                                      </div>
                                    </div>
                                  </div>

                                  {/* Right: Compact Laps Box */}
                                  <div className="shrink-0 rounded-xl border border-[#334155] bg-[#0f172a]/85 px-2 py-1.5 text-center font-mono tabular-nums">
                                    <div className="inline-flex items-center justify-center gap-1 text-sm font-extrabold text-white whitespace-nowrap">
                                      {row.type === 'race' && (
                                        <svg viewBox="0 0 18 14" className="h-2.5 w-3 shrink-0 rounded-[2px] border border-slate-500/70" aria-hidden="true">
                                          <rect x="0" y="0" width="4.5" height="4.66" fill="#fff" />
                                          <rect x="4.5" y="0" width="4.5" height="4.66" fill="#0f172a" />
                                          <rect x="9" y="0" width="4.5" height="4.66" fill="#fff" />
                                          <rect x="13.5" y="0" width="4.5" height="4.66" fill="#0f172a" />
                                          <rect x="0" y="4.66" width="4.5" height="4.66" fill="#0f172a" />
                                          <rect x="4.5" y="4.66" width="4.5" height="4.66" fill="#fff" />
                                          <rect x="9" y="4.66" width="4.5" height="4.66" fill="#0f172a" />
                                          <rect x="13.5" y="4.66" width="4.5" height="4.66" fill="#fff" />
                                          <rect x="0" y="9.32" width="4.5" height="4.68" fill="#fff" />
                                          <rect x="4.5" y="9.32" width="4.5" height="4.68" fill="#0f172a" />
                                          <rect x="9" y="9.32" width="4.5" height="4.68" fill="#fff" />
                                          <rect x="13.5" y="9.32" width="4.5" height="4.68" fill="#0f172a" />
                                        </svg>
                                      )}
                                      <span>{row.laps}v</span>
                                    </div>
                                    {row.type === 'race' && row.startLap !== undefined && (
                                      <div className="mt-0.5 text-[9.5px] text-slate-300 whitespace-nowrap">
                                        Voltas <span className="font-bold text-amber-300">{row.startLap}–{row.endLap}</span>
                                      </div>
                                    )}
                                    <div className="mx-auto mt-1 h-1 w-9 rounded-full bg-slate-500/60" />
                                  </div>
                                </div>
                              ) : (
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    {row.type !== 'fp' && (
                                      <button
                                        type="button"
                                        onClick={() => toggleStintCollapse(row.id)}
                                        title={isCollapsed ? 'Expandir stint' : 'Minimizar stint'}
                                        className="relative inline-flex shrink-0 items-center justify-center rounded-md transition-transform active:scale-95 cursor-pointer mr-0.5"
                                      >
                                        <DriverAvatar90s driver={row.driver} size={44} />
                                        {row.driver && row.driver !== 'ND' && (
                                          <span className="pointer-events-none absolute -top-1 -right-2 flex flex-col items-center gap-0.5 rounded bg-[#0f172a]/90 p-0.5 border border-slate-700/80 shadow">
                                            <span className="text-[9px] leading-none">🇧🇷</span>
                                            {DRIVER_STATE_MAP[row.driver] && (
                                              <BrazilStateFlagSvg
                                                stateCode={DRIVER_STATE_MAP[row.driver].code}
                                                width={14}
                                                height={9}
                                              />
                                            )}
                                          </span>
                                        )}
                                      </button>
                                    )}
                                    <span
                                      className={`inline-flex h-2.5 w-2.5 shrink-0 rounded-full ${row.type === 'fp'
                                        ? 'bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.7)]'
                                        : row.type === 'qualy'
                                          ? 'bg-[#eab308] shadow-[0_0_8px_rgba(234,179,8,0.7)]'
                                          : 'bg-[#22c55e] shadow-[0_0_8px_rgba(34,197,94,0.7)]'
                                        }`}
                                    />
                                    <div className="min-w-0">
                                      <span className={`inline-block rounded-md border px-2 py-0.5 text-xs font-extrabold uppercase tracking-wide ${labelBadgeClass}`}>
                                        {row.label}
                                      </span>
                                    </div>
                                  </div>
                                  <div className="text-right font-mono tabular-nums shrink-0">
                                    <div className="text-sm font-extrabold text-white tracking-tight">
                                      {formatMinutesToHHMM(row.startMin)} → {formatMinutesToHHMM(row.endMin)}
                                    </div>
                                    <div className="mt-0.5 inline-flex items-center justify-end gap-1.5 text-[11px] text-slate-300">
                                      <Clock className="h-3 w-3 shrink-0 text-[#eab308]" />
                                      <span>{row.durationMin.toFixed(1)} min</span>
                                      <span className="text-slate-500">•</span>
                                      <span className="font-bold text-white">{row.laps}v</span>
                                      {row.type === 'race' && row.startLap !== undefined && (
                                        <span className="inline-flex items-center gap-1 font-extrabold text-amber-300">
                                          <svg viewBox="0 0 18 14" className="h-2.5 w-3 shrink-0 rounded-[2px] border border-slate-500/70" aria-hidden="true">
                                            <rect x="0" y="0" width="4.5" height="4.66" fill="#fff" />
                                            <rect x="4.5" y="0" width="4.5" height="4.66" fill="#0f172a" />
                                            <rect x="9" y="0" width="4.5" height="4.66" fill="#fff" />
                                            <rect x="13.5" y="0" width="4.5" height="4.66" fill="#0f172a" />
                                            <rect x="0" y="4.66" width="4.5" height="4.66" fill="#0f172a" />
                                            <rect x="4.5" y="4.66" width="4.5" height="4.66" fill="#fff" />
                                            <rect x="9" y="4.66" width="4.5" height="4.66" fill="#0f172a" />
                                            <rect x="13.5" y="4.66" width="4.5" height="4.66" fill="#fff" />
                                            <rect x="0" y="9.32" width="4.5" height="4.68" fill="#fff" />
                                            <rect x="4.5" y="9.32" width="4.5" height="4.68" fill="#0f172a" />
                                            <rect x="9" y="9.32" width="4.5" height="4.68" fill="#fff" />
                                            <rect x="13.5" y="9.32" width="4.5" height="4.68" fill="#0f172a" />
                                          </svg>
                                          <span>V{row.startLap}–{row.endLap}</span>
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              )}

                              {!isCollapsed && row.type !== 'fp' && (
                                <>
                                  <div className="flex items-center gap-3">
                                    <div className="flex-1 min-w-0">
                                      <label className="mb-1 block text-[10px] font-semibold uppercase text-slate-400">
                                        Piloto
                                      </label>
                                      <select
                                        value={row.driver}
                                        onChange={(e) => {
                                          if (row.type === 'race') {
                                            updateRaceStint(row.stintNum, 'driver', e.target.value);
                                          } else {
                                            updatePreSession(row.type, 'driver', e.target.value);
                                          }
                                        }}
                                        className="w-full rounded-md border border-[#334155] bg-[#0f172a] px-2.5 py-2 text-xs text-slate-100 focus:border-[#eab308] focus:outline-none"
                                      >
                                        {getSelectableDriversForRow(row.driver).map((d) => {
                                          const allowed = canAssignDriver(row.id, d);
                                          return (
                                            <option key={d} value={d} disabled={!allowed}>
                                              {d}{!allowed ? ' (limite 6)' : ''}
                                            </option>
                                          );
                                        })}
                                      </select>
                                    </div>
                                  </div>

                                  <div className="space-y-3">
                                    {stintMode === 'planning' && row.type === 'race' && (
                                      <div className="flex items-center justify-between gap-2 rounded-xl border border-[#334155] bg-[#0f172a]/85 px-3 py-2.5">
                                        <div className="min-w-0 space-y-0.5">
                                          <div className="flex items-center gap-1.5">
                                            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-200">
                                              Salvar Volta
                                            </span>
                                            {row.saveLaps > 0 && (
                                              <span
                                                className={`inline-flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 text-[9.5px] font-extrabold ${row.saveLaps === 2
                                                    ? 'border-amber-400/60 bg-amber-500/20 text-amber-300'
                                                    : 'border-emerald-400/60 bg-emerald-500/20 text-emerald-300'
                                                  }`}
                                              >
                                                🌿 STINT +{row.saveLaps}v
                                              </span>
                                            )}
                                          </div>
                                          <div className="text-[10.5px] font-mono text-slate-300">
                                            {row.saveLaps > 0
                                              ? `Meta: ${row.saveTargetFuelL.toFixed(2)} L/v${!telemetry.isElms && row.saveTargetEnergyPct
                                                ? ` • ${row.saveTargetEnergyPct.toFixed(2)}%/v`
                                                : ''
                                              }`
                                              : 'Toque para tentar +1 ou +2 voltas'}
                                          </div>
                                        </div>
                                        <div className="inline-flex shrink-0 items-center rounded-lg border border-[#334155] bg-[#020617] p-0.5 text-[11px] font-extrabold">
                                          {[
                                            { val: 0, label: 'ND' },
                                            { val: 1, label: '+1v' },
                                            { val: 2, label: '+2v' },
                                          ].map((opt) => {
                                            const isSelected = (row.saveLaps || 0) === opt.val;
                                            return (
                                              <button
                                                key={`m2-save-opt-${row.stintNum}-${opt.val}`}
                                                type="button"
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  setStintSaveLaps(row.stintNum, opt.val);
                                                }}
                                                className={`rounded-md px-2 py-1 transition-all cursor-pointer active:scale-95 ${isSelected
                                                    ? opt.val === 2
                                                      ? 'bg-amber-500/25 text-amber-300 border border-amber-400/60'
                                                      : opt.val === 1
                                                        ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/60'
                                                        : 'bg-slate-700 text-white'
                                                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                                                  }`}
                                              >
                                                {opt.label}
                                              </button>
                                            );
                                          })}
                                        </div>
                                      </div>
                                    )}

                                    <div>
                                      <div className="mb-1.5 flex items-center justify-between text-[10px] font-semibold uppercase text-slate-400">
                                        <span>Pneus Início (Toque para alternar)</span>
                                      </div>
                                      <div className="grid grid-cols-4 gap-2">
                                        {TIRE_CORNERS.map(({ key }) => {
                                          const tireMeta = row.startTireMeta?.[key];
                                          const setStartVal = (val) => {
                                            if (row.type === 'race') {
                                              updateRaceStintTire(row.stintNum, 'tiresStart', key, val);
                                            } else {
                                              updatePreSessionTire(row.type, 'tiresStart', key, val);
                                            }
                                          };
                                          return (
                                            <StartTireToggleButton
                                              key={`m-start-${key}`}
                                              corner={key}
                                              tireMeta={tireMeta}
                                              stintMode={stintMode}
                                              onToggle={() => setTirePitModalRowId(row.id)}
                                            />
                                          );
                                        })}
                                      </div>
                                    </div>

                                    {stintMode === 'planning' && (
                                      <div>
                                        <div className="mb-1.5 flex items-center justify-between text-[10px] font-semibold uppercase text-slate-400">
                                          <span>Pneus Fim Estimado ({row.laps}v)</span>
                                        </div>
                                        <div className="grid grid-cols-4 gap-2">
                                          {TIRE_CORNERS.map(({ key }) => {
                                            const estPct = row.endTireMeta?.[key]?.pct ?? 100;
                                            const isWet = Boolean(row.endTireMeta?.[key]?.isWet);
                                            return (
                                              <div
                                                key={`m-p1-plan-end-${key}`}
                                                className={`flex flex-col items-center justify-center rounded-md border px-2 py-1.5 font-mono text-xs font-semibold ${getTireBadgeClasses(
                                                  estPct
                                                )}`}
                                              >
                                                <span className="text-[10px] uppercase tracking-wider opacity-90 leading-none">
                                                  {key} {isWet ? '💧' : ''}
                                                </span>
                                                <span className="tabular-nums leading-tight mt-1 text-[11px] font-bold">
                                                  ~{estPct}%
                                                </span>
                                              </div>
                                            );
                                          })}
                                        </div>
                                      </div>
                                    )}

                                    {stintMode === 'race' && (
                                      <div>
                                        <div className="mb-1.5 flex items-center justify-between text-[10px] font-semibold uppercase text-slate-400">
                                          <span>Pneus Fim — Borracha Restante</span>
                                          {row.tiresEndEnabled && (
                                            <button
                                              type="button"
                                              onClick={() => {
                                                if (row.type === 'race') {
                                                  updateRaceStint(row.stintNum, 'tiresEndEnabled', false);
                                                } else {
                                                  updatePreSession(row.type, 'tiresEndEnabled', false);
                                                }
                                              }}
                                              className="inline-flex items-center gap-1 rounded border border-slate-600/70 bg-slate-800/80 px-2 py-0.5 text-[10px] font-semibold text-slate-300 transition-colors hover:border-red-500/50 hover:bg-red-500/10 hover:text-red-300"
                                            >
                                              × Desregistrar
                                            </button>
                                          )}
                                        </div>
                                        {!row.tiresEndEnabled ? (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              if (row.type === 'race') {
                                                updateRaceStint(row.stintNum, 'tiresEndEnabled', true);
                                              } else {
                                                updatePreSession(row.type, 'tiresEndEnabled', true);
                                              }
                                              setTiresEndModalTarget({
                                                type: row.type,
                                                stintNum: row.stintNum,
                                                label: row.label,
                                              });
                                            }}
                                            className="w-full rounded-md border border-dashed border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-300 transition-colors hover:border-amber-400 hover:bg-amber-500/20 cursor-pointer"
                                          >
                                            + Registrar Desgaste de Fim de Stint
                                          </button>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setTiresEndModalTarget({
                                                type: row.type,
                                                stintNum: row.stintNum,
                                                label: row.label,
                                              })
                                            }
                                            title="Clique para editar os 4 pneus"
                                            className="w-full grid grid-cols-4 gap-2 cursor-pointer"
                                          >
                                            {TIRE_CORNERS.map(({ key }) => {
                                              const val = Math.min(100, Math.max(0, Number(row.tiresEnd[key]) || 0));
                                              return (
                                                <div
                                                  key={`m-end-${key}`}
                                                  className={`flex flex-col items-center justify-center rounded-md border px-2 py-1.5 text-xs font-mono font-semibold ${getTireBadgeClasses(
                                                    val
                                                  )}`}
                                                >
                                                  <span className="text-[10px] uppercase tracking-wider opacity-90 leading-none">
                                                    {key} {row.endTireMeta?.[key]?.tireId || ''}
                                                  </span>
                                                  <span className="tabular-nums leading-tight mt-1 text-[11px] font-bold">
                                                    {val}%
                                                  </span>
                                                </div>
                                              );
                                            })}
                                          </button>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </>
                              )}
                            </div>
                            {stintMode === 'race' && (
                              <CheckeredStripButton
                                done={isStintDone}
                                onToggle={() => toggleCompletedItem(row.id)}
                                roundedClass="rounded-r-xl"
                              />
                            )}
                          </div>
                        )}

                        {row.type === 'race' && !row.isLastStint && (() => {
                          const pitTireCount = getTireCountForScenario(row.pitScenario);
                          const nextRaceRow = enrichedSchedule.find(
                            (r) => r.type === 'race' && r.stintNum === row.stintNum + 1
                          );
                          const usedPitTireCount = TIRE_CORNERS.filter(
                            ({ key }) => nextRaceRow?.startTireMeta?.[key]?.mode === 'used'
                          ).length;
                          const tireLabelText =
                            pitTireCount <= 0
                              ? 'Manter'
                              : usedPitTireCount === pitTireCount
                                ? `${pitTireCount} Troca${pitTireCount > 1 ? 's' : ''} (Usado${pitTireCount > 1 ? 's' : ''})`
                                : usedPitTireCount > 0
                                  ? `${pitTireCount} Trocas (${usedPitTireCount} Usado${usedPitTireCount > 1 ? 's' : ''})`
                                  : `${pitTireCount} Troca${pitTireCount > 1 ? 's' : ''}`;
                          return (
                            <div className="relative pl-4">
                              <div
                                className={`pointer-events-none absolute left-1.5 top-0 bottom-0 w-px ${stintMode === 'planning' ? 'bg-indigo-500/35' : 'bg-amber-500/35'
                                  }`}
                              />
                              <span
                                className={`pointer-events-none absolute left-[3px] top-1/2 -translate-y-1/2 h-2 w-2 rounded-full ${stintMode === 'planning' ? 'bg-indigo-400' : 'bg-[#eab308]'
                                  }`}
                              />
                              <div
                                style={isPitDone ? CHECKERED_BG_STYLE : undefined}
                                className={`flex items-stretch overflow-hidden rounded-xl border transition-all ${stintMode === 'planning'
                                  ? 'border-indigo-500/45 bg-gradient-to-r from-[#161932] via-[#151828] to-[#131722]'
                                  : 'border-amber-500/45 bg-gradient-to-r from-[#271b0d] via-[#1c1610] to-[#171821]'
                                  } ${isPitDone ? 'opacity-85' : ''}`}
                              >
                                <div className="flex flex-1 min-w-0 flex-col gap-2 px-2.5 py-2">
                                  {/* Row 1: Pit Stop Title + Time Pill */}
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                      <div
                                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${stintMode === 'planning'
                                            ? 'border-indigo-400/40 bg-indigo-500/20 text-indigo-300'
                                            : 'border-amber-400/40 bg-amber-500/20 text-[#eab308]'
                                          }`}
                                      >
                                        <Wrench className="h-3.5 w-3.5" />
                                      </div>
                                      <div className="min-w-0 leading-tight">
                                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-white">
                                          Pit Stop {String(row.stintNum).padStart(2, '0')}
                                        </div>
                                        <div className="text-[10px] text-slate-400 truncate">
                                          {isPitDone ? 'Parada Concluída • ' : ''}Voltas {row.endLap} → {row.endLap + 1}
                                        </div>
                                      </div>
                                    </div>

                                    {stintMode === 'race' ? (
                                      <div className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-400/50 bg-[#0f172a]/80 px-2 py-1 text-[10.5px] font-mono font-extrabold text-amber-200">
                                        <Clock className="h-3 w-3 shrink-0 text-[#eab308]" />
                                        <FreeNumericInput
                                          min={0}
                                          allowDecimal={true}
                                          value={Number(row.pitStationarySec.toFixed(1))}
                                          onCommit={(val) =>
                                            updateRaceStint(row.stintNum, 'pitTotalSecOverride', val)
                                          }
                                          className={`w-11 rounded border px-1 py-0.5 text-center text-[10px] font-mono tabular-nums focus:outline-none ${row.isPitOverridden
                                            ? 'border-amber-400 bg-amber-500/15 text-amber-200 font-bold'
                                            : 'border-[#334155] bg-[#1e293b] text-white font-bold'
                                            }`}
                                        />
                                        <span>s</span>
                                        <span className="text-[9.5px] font-normal text-amber-300/90">(+{row.pitlaneLossSec}s)</span>
                                        {row.isPitOverridden && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              updateRaceStint(row.stintNum, 'pitTotalSecOverride', null)
                                            }
                                            className="rounded border border-slate-600 px-1 text-[9px] text-slate-300 hover:text-white cursor-pointer"
                                            title="Voltar ao cálculo automático"
                                          >
                                            auto
                                          </button>
                                        )}
                                      </div>
                                    ) : (
                                      <div className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-indigo-400/50 bg-[#0f172a]/80 px-2.5 py-1 text-[11px] font-mono font-extrabold text-indigo-200 whitespace-nowrap">
                                        <Clock className="h-3 w-3 shrink-0 text-indigo-300" />
                                        <span>{row.pitStationarySec.toFixed(1)}s</span>
                                        <span className="text-[10px] font-semibold text-slate-300">(+{row.pitlaneLossSec}s)</span>
                                      </div>
                                    )}
                                  </div>

                                  {/* Row 2: 4 Compact Mini-Cards (Pneus, Comb, Energia, Estratégia) */}
                                  <div className={`grid gap-1.5 ${telemetry.isElms ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-4'}`}>
                                    <div className="flex items-center gap-1.5 rounded-lg border border-slate-700/70 bg-[#0f172a]/65 px-2 py-1.5 min-w-0">
                                      <Disc className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                                      <div className="min-w-0 leading-tight">
                                        <div className={`truncate text-[10px] font-extrabold ${usedPitTireCount > 0 ? 'text-amber-300' : 'text-white'}`}>
                                          {tireLabelText}
                                        </div>
                                        {pitTireCount > 0 && (
                                          <div className="mt-0.5 flex items-center gap-0.5">
                                            {Array.from({ length: pitTireCount }).map((_, ti) => (
                                              <Disc
                                                key={`m2-pt-${ti}`}
                                                className={`h-2.5 w-2.5 ${ti < usedPitTireCount ? 'text-amber-400' : 'text-[#22c55e]'}`}
                                              />
                                            ))}
                                          </div>
                                        )}
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-1.5 rounded-lg border border-slate-700/70 bg-[#0f172a]/65 px-2 py-1.5 min-w-0">
                                      <Fuel className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                                      <div className="min-w-0 leading-tight">
                                        <div className="text-[10.5px] font-mono font-extrabold text-white">
                                          {Math.round(row.deltaLiters || 0)}L
                                        </div>
                                        <div className="text-[9px] text-slate-400">Combustível</div>
                                      </div>
                                    </div>

                                    {!telemetry.isElms && (
                                      <div className="flex items-center gap-1.5 rounded-lg border border-slate-700/70 bg-[#0f172a]/65 px-2 py-1.5 min-w-0">
                                        <Zap className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                                        <div className="min-w-0 leading-tight">
                                          <div className="text-[10.5px] font-mono font-extrabold text-white">
                                            {Math.round(row.deltaEnergyPct || 0)}%
                                          </div>
                                          <div className="text-[9px] text-slate-400">Energia</div>
                                        </div>
                                      </div>
                                    )}

                                    <div className="flex items-center justify-center rounded-lg border border-slate-700/70 bg-[#0f172a]/65 px-1.5 py-1 min-w-0">
                                      <PitScenarioPicker
                                        value={row.pitScenario}
                                        onChange={(val) => updateRaceStint(row.stintNum, 'pitScenario', val)}
                                        row={row}
                                        params={params}
                                        stintMode={stintMode}
                                        compact={true}
                                      />
                                    </div>
                                  </div>
                                </div>
                                {stintMode === 'race' && (
                                  <CheckeredStripButton
                                    done={isPitDone}
                                    onToggle={() => toggleCompletedItem(`pit_${row.stintNum}`)}
                                    roundedClass="rounded-r-xl"
                                  />
                                )}
                              </div>
                            </div>
                          );
                        })()}
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>

              </section>
            </div>
          </main>

          {/* TIRE CORNER RANKING MODAL */}
          {selectedTireCornerModal && (() => {
            const rec = tireRecommendations[selectedTireCornerModal];
            const items = rec?.all || [];
            return (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
                onClick={() => setSelectedTireCornerModal(null)}
              >
                <div
                  className="w-full max-w-md rounded-2xl border border-[#334155] bg-[#0f172a] shadow-2xl overflow-hidden"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between border-b border-[#334155] bg-[#1e293b] px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Disc className="h-4 w-4 text-[#22c55e]" />
                      <div>
                        <h3 className="text-sm font-bold text-white">
                          Pneus Usados — {rec?.key} ({rec?.label})
                        </h3>
                        <p className="text-[11px] text-slate-400">
                          Ordenados do melhor para o pior desgaste
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedTireCornerModal(null)}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#334155] bg-[#0f172a] text-slate-400 hover:text-white cursor-pointer"
                      title="Fechar"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="max-h-[65vh] overflow-y-auto p-4 space-y-2.5">
                    {items.length === 0 ? (
                      <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-400">
                        <AlertTriangle className="h-4 w-4 text-amber-400" />
                        <span>Nenhum pneu usado registrado para este lado.</span>
                      </div>
                    ) : (
                      items.map((item, idx) => (
                        <div
                          key={item.id}
                          className={`rounded-xl border p-3 ${idx === 0
                            ? 'border-emerald-500/45 bg-emerald-950/25'
                            : 'border-[#334155] bg-[#1e293b]/80'
                            }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="inline-flex h-5 min-w-[24px] items-center justify-center rounded bg-[#0f172a] border border-[#334155] px-1.5 font-mono text-[11px] font-bold text-slate-300">
                                {idx + 1}º
                              </span>
                              <span className="font-mono text-xs font-bold text-amber-300">
                                {item.tireId}
                              </span>
                              <span className="text-xs text-slate-300">
                                ({item.sourceLabel})
                              </span>
                              {idx === 0 && (
                                <span className="rounded bg-emerald-500/15 border border-emerald-500/40 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#22c55e]">
                                  MELHOR
                                </span>
                              )}
                            </div>
                            <span
                              className={`font-mono text-base font-extrabold tabular-nums ${getTireTextColor(
                                item.pct
                              )}`}
                            >
                              {item.pct}%
                            </span>
                          </div>
                          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                            <div
                              className={`h-full transition-all ${getTireBarColor(item.pct)}`}
                              style={{ width: `${item.pct}%` }}
                            />
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* CIRCUIT PICKER MODAL */}
          {circuitModalOpen && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
              onClick={() => setCircuitModalOpen(false)}
            >
              <div
                className="w-full max-w-2xl rounded-2xl border border-[#334155] bg-[#0f172a] shadow-2xl overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between border-b border-[#334155] bg-[#1e293b] px-4 py-3">
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-[#eab308]" />
                    <div>
                      <h3 className="text-sm font-bold text-white">Selecionar Circuito</h3>
                      <p className="text-[11px] text-slate-400">
                        Escolha a pista pelo país e traçado
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCircuitModalOpen(false)}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#334155] bg-[#0f172a] text-slate-400 hover:text-white cursor-pointer"
                    title="Fechar"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="max-h-[70vh] overflow-y-auto p-4 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {LMU_CIRCUITS.map((circuit) => {
                    const isSelected = circuit.id === selectedCircuit.id;
                    return (
                      <button
                        type="button"
                        key={circuit.id}
                        onClick={() => {
                          handleParamChange('circuitId', circuit.id);
                          setCircuitModalOpen(false);
                        }}
                        className={`flex flex-col justify-between rounded-xl border p-3 text-left transition-all cursor-pointer ${isSelected
                          ? 'border-amber-500 bg-amber-500/15 shadow-[0_0_12px_rgba(234,179,8,0.2)]'
                          : 'border-[#334155] bg-[#1e293b]/80 hover:border-amber-500/50 hover:bg-[#1e293b]'
                          }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-lg leading-none">{circuit.flag}</span>
                          {isSelected && (
                            <span className="rounded bg-amber-500/20 border border-amber-500/50 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-300">
                              Atual
                            </span>
                          )}
                        </div>
                        <CircuitTrackSvg
                          svgPath={circuit.svgPath}
                          spin3d={isSelected}
                          className={`my-2 h-12 w-full ${isSelected ? 'text-[#eab308]' : 'text-slate-300'
                            }`}
                        />
                        <div>
                          <div className="text-xs font-bold text-white leading-tight">
                            {circuit.shortName}
                          </div>
                          <div className="text-[10px] text-slate-400">{circuit.country}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* CALENDAR EVENT DRIVER SIGNUP MODAL */}
          {calendarEventModal && (() => {
            const signups = eventSignups[calendarEventModal.id] || [];
            const availableDrivers = DRIVERS.filter((d) => d !== 'ND');
            return (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
                onClick={() => setCalendarEventModal(null)}
              >
                <div
                  className="w-full max-w-md rounded-2xl border border-[#334155] bg-[#0f172a] shadow-2xl overflow-hidden"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between border-b border-[#334155] bg-[#1e293b] px-4 py-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <Calendar className="h-4 w-4 shrink-0 text-[#eab308]" />
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-bold text-white">
                          {calendarEventModal.track}
                        </h3>
                        <p className="text-[11px] text-slate-400">
                          {calendarEventModal.dates} • {calendarEventModal.classes}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCalendarEventModal(null)}
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#334155] bg-[#0f172a] text-slate-400 hover:text-white cursor-pointer"
                      title="Fechar"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="max-h-[72vh] overflow-y-auto p-4 space-y-4">
                    <form onSubmit={handleSaveEventSignup} className="space-y-3 rounded-xl border border-[#334155] bg-[#1e293b]/70 p-3">
                      <div>
                        <label className="mb-1 block text-[10px] font-semibold uppercase text-slate-400">
                          Pré-cadastro de Piloto
                        </label>
                        <select
                          value={signupDriverDraft}
                          onChange={(e) => {
                            const nextDrv = e.target.value;
                            setSignupDriverDraft(nextDrv);
                            const found = signups.find((s) => s.driver === nextDrv);
                            if (found?.classes?.length) setSignupClassesDraft(found.classes);
                          }}
                          className="w-full rounded-lg border border-[#334155] bg-[#0f172a] px-2.5 py-2 text-xs font-semibold text-white focus:border-[#eab308] focus:outline-none"
                        >
                          {availableDrivers.map((d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="mb-1.5 block text-[10px] font-semibold uppercase text-slate-400">
                          Categorias viáveis (marque uma ou mais)
                        </label>
                        <div className="flex flex-wrap gap-2">
                          {LMU_CAR_CLASSES.map((cls) => {
                            const checked = signupClassesDraft.includes(cls.id);
                            return (
                              <button
                                type="button"
                                key={cls.id}
                                onClick={() => toggleSignupClass(cls.id)}
                                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${checked
                                  ? 'border-amber-500 bg-amber-500/20 text-amber-200'
                                  : 'border-[#334155] bg-[#0f172a] text-slate-400 hover:text-slate-200'
                                  }`}
                              >
                                <span
                                  className={`inline-flex h-3.5 w-3.5 items-center justify-center rounded border text-[9px] ${checked
                                    ? 'border-amber-400 bg-amber-400 text-slate-950'
                                    : 'border-slate-500'
                                    }`}
                                >
                                  {checked ? '✓' : ''}
                                </span>
                                {cls.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <button
                        type="submit"
                        className="w-full rounded-lg bg-[#eab308] px-3 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer"
                      >
                        Confirmar Pré-cadastro
                      </button>
                    </form>

                    <div>
                      <div className="mb-2 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-300">
                        <span>Pilotos Pré-cadastrados ({signups.length})</span>
                      </div>
                      {signups.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-[#334155] py-4 text-center text-xs text-slate-500">
                          Nenhum piloto pré-cadastrado nesta etapa ainda.
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {signups.map((item) => (
                            <div
                              key={item.driver}
                              className="flex items-center justify-between gap-2 rounded-xl border border-[#334155] bg-[#1e293b]/80 px-3 py-2"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <DriverAvatar90s driver={item.driver} size={46} />
                                <div className="min-w-0">
                                  <div className="truncate text-xs font-bold text-white">
                                    {item.driver}
                                  </div>
                                  <div className="mt-0.5 flex flex-wrap gap-1">
                                    {(item.classes || []).map((cid) => {
                                      const meta = LMU_CAR_CLASSES.find((c) => c.id === cid);
                                      return (
                                        <span
                                          key={cid}
                                          className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase ${meta?.badgeClass || 'border-slate-600 text-slate-300'
                                            }`}
                                        >
                                          {meta?.label || cid}
                                        </span>
                                      );
                                    })}
                                  </div>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleRemoveEventSignup(calendarEventModal.id, item.driver)}
                                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded border border-[#334155] bg-[#0f172a] text-slate-400 hover:text-red-400 cursor-pointer"
                                title="Remover pré-cadastro"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* PITBOX GT3 TIRE PICKER MODAL */}
          {tirePitModalRowId && (() => {
            const modalRow = enrichedSchedule.find((r) => r.id === tirePitModalRowId);
            if (!modalRow) return null;

            const setCornerVal = (corner, val) => {
              if (modalRow.type === 'race') {
                updateRaceStintTire(modalRow.stintNum, 'tiresStart', corner, val);
              } else {
                updatePreSessionTire(modalRow.type, 'tiresStart', corner, val);
              }
            };

            const setAllCorners = (val) => {
              const nextMap = { FL: val, FR: val, RL: val, RR: val };
              if (modalRow.type === 'race') {
                updateRaceStint(modalRow.stintNum, 'tiresStart', nextMap);
              } else {
                updatePreSession(modalRow.type, 'tiresStart', nextMap);
              }
            };

            const isHypercar = params.carClass === 'Hypercar';
            const isPrototype =
              params.carClass === 'Hypercar' ||
              params.carClass === 'LMP2' ||
              params.carClass === 'LMP3';

            const getCornerMeta = (cornerKey) => {
              const meta = modalRow.startTireMeta?.[cornerKey];
              const mode = meta?.mode || 'new';
              const compound = meta?.compound || null;
              const isKeep = mode === 'keep';
              const isWet = mode === 'wet' || (isKeep && Boolean(meta?.isWet));
              const canKeep = stintMode === 'planning' || Boolean(meta?.canKeep);
              return { meta, mode, compound, isKeep, isWet, canKeep };
            };

            const renderWheelPill = (cornerKey, alignRight) => {
              const { mode, compound, isKeep, isWet } = getCornerMeta(cornerKey);
              const tirePillColor =
                mode === 'wet'
                  ? 'border-blue-400 bg-blue-500/25 text-sky-200 shadow-[0_0_12px_rgba(56,189,248,0.3)]'
                  : mode === 'new'
                    ? compound === 'soft'
                      ? 'border-rose-400 bg-rose-500/25 text-rose-200 shadow-[0_0_12px_rgba(244,63,94,0.28)]'
                      : compound === 'hard'
                        ? 'border-slate-300 bg-slate-200/20 text-white shadow-[0_0_12px_rgba(226,232,240,0.22)]'
                        : 'border-emerald-400 bg-emerald-500/20 text-emerald-300 shadow-[0_0_12px_rgba(34,197,94,0.25)]'
                    : mode === 'keep'
                      ? isWet
                        ? 'border-blue-400/45 bg-blue-500/15 text-sky-200'
                        : 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200'
                      : 'border-amber-400 bg-amber-500/20 text-amber-300 shadow-[0_0_12px_rgba(234,179,8,0.25)]';

              return (
                <div
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-mono text-[11px] font-extrabold transition-all duration-300 ease-out ${tirePillColor} ${isKeep
                    ? alignRight
                      ? 'translate-x-2 scale-95'
                      : '-translate-x-2 scale-95'
                    : 'translate-x-0 scale-100'
                    }`}
                  title={isKeep ? `${cornerKey}: Instalado no carro (Manter)` : `${cornerKey}: No box para troca`}
                >
                  <span className="leading-none">{cornerKey}</span>
                  {isWet ? (
                    <Droplets className="h-3 w-3 text-sky-300" />
                  ) : (
                    <Sun className="h-3 w-3 text-amber-300" />
                  )}
                </div>
              );
            };

            const renderCornerBox = (cornerKey) => {
              const { mode, compound, isWet, canKeep } = getCornerMeta(cornerKey);
              const topRowOptions = isHypercar
                ? [
                  { id: 'soft', val: 'soft', label: 'Soft', icon: 'sun' },
                  { id: 'hard', val: 'hard', label: 'Hard', icon: 'sun' },
                  { id: 'wet', val: 'wet', label: 'Wet', icon: 'drop' },
                ]
                : [
                  { id: 'new', val: 100, label: 'Seco', icon: 'sun' },
                  { id: 'wet', val: 'wet', label: 'Chuva', icon: 'drop' },
                ];
              const bottomRowOptions = [
                ...(canKeep
                  ? [{ id: 'keep', val: 'keep', label: 'Manter', icon: isWet ? 'drop' : 'sun' }]
                  : []),
                {
                  id: 'used',
                  val: stintMode === 'planning' ? 'used' : 'ND',
                  label: 'Usado',
                  icon: 'sun',
                },
              ];

              const renderOptionBtn = (opt) => {
                const active =
                  opt.id === 'soft' || opt.id === 'hard'
                    ? mode === 'new' && compound === opt.id
                    : mode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setCornerVal(cornerKey, opt.val)}
                    className={`inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-md border px-2 py-1.5 text-[10.5px] sm:text-[11px] font-bold transition-all cursor-pointer active:scale-95 ${active
                      ? opt.id === 'wet'
                        ? 'border-blue-400 bg-blue-500/30 text-sky-200 shadow-[0_0_8px_rgba(56,189,248,0.25)]'
                        : opt.id === 'soft'
                          ? 'border-rose-400 bg-rose-500/30 text-rose-200 shadow-[0_0_8px_rgba(244,63,94,0.25)]'
                          : opt.id === 'hard'
                            ? 'border-slate-300 bg-slate-200/25 text-white shadow-[0_0_8px_rgba(226,232,240,0.2)]'
                            : opt.id === 'new'
                              ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200 shadow-[0_0_8px_rgba(34,197,94,0.2)]'
                              : opt.id === 'keep'
                                ? 'border-slate-300 bg-slate-600/50 text-white shadow-[0_0_8px_rgba(148,163,184,0.25)]'
                                : 'border-amber-400 bg-amber-500/25 text-amber-200 shadow-[0_0_8px_rgba(234,179,8,0.2)]'
                      : 'border-[#334155] bg-[#0f172a] text-slate-300 hover:border-slate-500 hover:text-white'
                      }`}
                  >
                    {opt.icon === 'drop' ? (
                      <Droplets className="h-3 w-3 shrink-0 text-sky-300" />
                    ) : (
                      <Sun className="h-3 w-3 shrink-0 text-amber-300" />
                    )}
                    <span>{opt.label}</span>
                  </button>
                );
              };

              return (
                <div className="w-full max-w-[205px] rounded-xl border border-slate-700/80 bg-[#111827]/90 p-2 space-y-1.5">
                  <div className={`grid gap-1 ${isHypercar ? 'grid-cols-3' : 'grid-cols-2'}`}>
                    {topRowOptions.map(renderOptionBtn)}
                  </div>
                  <div className={`grid gap-1 ${bottomRowOptions.length === 2 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                    {bottomRowOptions.map(renderOptionBtn)}
                  </div>
                </div>
              );
            };

            return (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-4 backdrop-blur-sm"
                onClick={() => setTirePitModalRowId(null)}
              >
                <div
                  className="w-full max-w-lg rounded-2xl border border-[#334155] bg-[#0f172a] shadow-2xl overflow-hidden"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between border-b border-[#334155] bg-[#1e293b] px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Disc className="h-4 w-4 text-[#22c55e]" />
                      <div>
                        <h3 className="text-sm font-bold text-white">
                          Box — {modalRow.label}
                        </h3>
                        <p className="text-[11px] text-slate-400">
                          Selecione os pneus por canto (Manter = instalado no carro)
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTirePitModalRowId(null)}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#334155] bg-[#0f172a] text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="p-3 sm:p-4 space-y-3">
                    {/* Quick All-4 Presets */}
                    <div className="space-y-1.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Atalhos Rápidos
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {isHypercar ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setAllCorners('soft')}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/50 bg-rose-500/15 px-2.5 py-1.5 text-xs font-bold text-rose-300 hover:bg-rose-500/25 cursor-pointer"
                            >
                              <Sun className="h-3.5 w-3.5 text-rose-300" />
                              4x Soft
                            </button>
                            <button
                              type="button"
                              onClick={() => setAllCorners('hard')}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-400/50 bg-slate-200/15 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-slate-200/25 cursor-pointer"
                            >
                              <Sun className="h-3.5 w-3.5 text-slate-200" />
                              4x Hard
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setAllCorners(100)}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/45 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
                          >
                            <Sun className="h-3.5 w-3.5 text-amber-300" />
                            4x Seco
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setAllCorners('wet')}
                          className="inline-flex items-center gap-1 rounded-lg border border-blue-400/50 bg-blue-500/15 px-2.5 py-1.5 text-xs font-bold text-sky-300 hover:bg-blue-500/25 cursor-pointer"
                        >
                          <Droplets className="h-3.5 w-3.5 text-sky-300" />
                          {isHypercar ? '4x Wet' : '4x Chuva'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setAllCorners(stintMode === 'planning' ? 'used' : 'ND')}
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-500/50 bg-amber-500/15 px-2.5 py-1.5 text-xs font-bold text-amber-300 hover:bg-amber-500/25 cursor-pointer"
                        >
                          <Sun className="h-3.5 w-3.5 text-amber-300" />
                          4x Usado
                        </button>
                        {(stintMode === 'planning' ||
                          TIRE_CORNERS.every(({ key }) => modalRow.startTireMeta?.[key]?.canKeep)) && (
                            <button
                              type="button"
                              onClick={() => setAllCorners('keep')}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#334155] bg-[#1e293b] px-2.5 py-1.5 text-xs font-bold text-slate-200 hover:border-slate-400 cursor-pointer"
                            >
                              4x Manter
                            </button>
                          )}
                      </div>
                    </div>

                    {/* Pitbox Top-Down Car Diagram (4 corners + center car + wheel pills) */}
                    <div className="relative rounded-xl border border-dashed border-slate-600/60 bg-[#0b1120] p-2.5 sm:p-3.5 space-y-2">
                      {/* Top Row: FL & FR Corner Controls */}
                      <div className="grid grid-cols-2 gap-2 sm:gap-4">
                        <div className="flex justify-start">{renderCornerBox('FL')}</div>
                        <div className="flex justify-end">{renderCornerBox('FR')}</div>
                      </div>

                      {/* Center: Wheel Pills + Car Blueprint */}
                      <div className="flex items-center justify-center gap-2 sm:gap-4 py-1">
                        <div className="flex flex-col justify-between gap-12 sm:gap-16">
                          {renderWheelPill('FL', true)}
                          {renderWheelPill('RL', true)}
                        </div>

                        <div className="flex items-center justify-center px-1">
                          {isPrototype ? (
                            <svg
                              viewBox="0 0 140 260"
                              fill="none"
                              className="h-36 w-20 sm:h-44 sm:w-24 drop-shadow-[0_0_10px_rgba(234,179,8,0.18)]"
                              aria-hidden="true"
                            >
                              {/* Outer Body Silhouette (Le Mans Prototype / Hypercar) */}
                              <path
                                d="M36 22 C48 10, 92 10, 104 22 C114 32, 118 48, 117 72 L113 96 C110 112, 110 148, 114 166 L118 192 C119 212, 115 232, 108 242 L32 242 C25 232, 21 212, 22 192 L26 166 C30 148, 30 112, 27 96 L23 72 C22 48, 26 32, 36 22 Z"
                                stroke="#eab308"
                                strokeWidth="1.5"
                                strokeLinejoin="round"
                              />
                              <path d="M40 18 C54 14, 86 14, 100 18" stroke="#38bdf8" strokeWidth="1" strokeOpacity="0.7" />
                              <path d="M52 24 L48 84 M88 24 L92 84" stroke="#eab308" strokeWidth="1" strokeOpacity="0.8" />
                              <path d="M27 42 L44 38 M26 50 L44 46 M113 42 L96 38 M114 50 L96 46" stroke="#38bdf8" strokeWidth="0.9" strokeOpacity="0.65" />
                              <path
                                d="M50 84 C54 66, 86 66, 90 84 C93 108, 89 136, 82 152 C77 162, 63 162, 58 152 C51 136, 47 108, 50 84 Z"
                                stroke="#eab308"
                                strokeWidth="1.4"
                                strokeLinejoin="round"
                              />
                              <path
                                d="M55 86 C58 73, 82 73, 85 86 C86 100, 82 114, 70 116 C58 114, 54 100, 55 86 Z"
                                stroke="#38bdf8"
                                strokeWidth="1"
                              />
                              <path d="M32 104 C38 118, 38 154, 32 174 M108 104 C102 118, 102 154, 108 174" stroke="#38bdf8" strokeWidth="0.9" strokeOpacity="0.6" />
                              <line x1="70" y1="158" x2="70" y2="232" stroke="#eab308" strokeWidth="1.4" />
                              <path d="M52 176 L52 214 M88 176 L88 214" stroke="#38bdf8" strokeWidth="0.85" strokeOpacity="0.55" />
                              <rect x="20" y="232" width="100" height="12" rx="2" stroke="#eab308" strokeWidth="1.3" />
                              <line x1="20" y1="238" x2="120" y2="238" stroke="#38bdf8" strokeWidth="0.9" strokeOpacity="0.7" />
                              <rect x="17" y="226" width="3.5" height="22" rx="1.5" stroke="#eab308" strokeWidth="1.2" />
                              <rect x="119.5" y="226" width="3.5" height="22" rx="1.5" stroke="#eab308" strokeWidth="1.2" />
                            </svg>
                          ) : (
                            <svg
                              viewBox="0 0 140 260"
                              fill="none"
                              className="h-36 w-20 sm:h-44 sm:w-24 drop-shadow-[0_0_10px_rgba(234,179,8,0.18)]"
                              aria-hidden="true"
                            >
                              <path
                                d="M42 18 C52 10, 88 10, 98 18 C110 26, 116 38, 116 52 L116 90 C114 102, 112 115, 112 135 C112 152, 118 164, 119 178 C120 198, 117 222, 108 238 C98 248, 42 248, 32 238 C23 222, 20 198, 21 178 C22 164, 28 152, 28 135 C28 115, 26 102, 24 90 L24 52 C24 38, 30 26, 42 18 Z"
                                stroke="#eab308"
                                strokeWidth="1.5"
                                strokeLinejoin="round"
                              />
                              <path d="M32 32 C46 18, 94 18, 108 32" stroke="#eab308" strokeWidth="1" strokeOpacity="0.85" />
                              <path d="M48 22 L34 86 M92 22 L106 86" stroke="#eab308" strokeWidth="1" strokeOpacity="0.8" />
                              <path d="M60 22 L57 76 M80 22 L83 76" stroke="#38bdf8" strokeWidth="0.8" strokeOpacity="0.45" />
                              <g transform="translate(36 42) rotate(18)">
                                <ellipse cx="0" cy="0" rx="6.5" ry="9.5" stroke="#eab308" strokeWidth="1.3" />
                                <circle cx="0" cy="-1" r="3.8" stroke="#38bdf8" strokeWidth="0.9" strokeOpacity="0.85" />
                              </g>
                              <g transform="translate(104 42) rotate(-18)">
                                <ellipse cx="0" cy="0" rx="6.5" ry="9.5" stroke="#eab308" strokeWidth="1.3" />
                                <circle cx="0" cy="-1" r="3.8" stroke="#38bdf8" strokeWidth="0.9" strokeOpacity="0.85" />
                              </g>
                              <path d="M25 104 L13 107 C10 108, 10 115, 14 116 L26 113 Z" stroke="#eab308" strokeWidth="1.2" strokeLinejoin="round" />
                              <path d="M115 104 L127 107 C130 108, 130 115, 126 116 L114 113 Z" stroke="#eab308" strokeWidth="1.2" strokeLinejoin="round" />
                              <rect x="61" y="120" width="7" height="58" fill="#38bdf8" fillOpacity="0.16" />
                              <rect x="72" y="120" width="7" height="58" fill="#38bdf8" fillOpacity="0.16" />
                              <path d="M34 94 C44 74, 96 74, 106 94 L98 122 C82 118, 58 118, 42 122 Z" stroke="#eab308" strokeWidth="1.3" strokeLinejoin="round" />
                              <path d="M39 95 C48 80, 92 80, 101 95 L95 117 C80 114, 60 114, 45 117 Z" stroke="#38bdf8" strokeWidth="1" strokeLinejoin="round" />
                              <path d="M44 86 L72 79 M72 79 L98 89" stroke="#38bdf8" strokeWidth="0.7" strokeOpacity="0.5" />
                              <path d="M34 94 C31 118, 30 148, 34 178 L42 178 C43 154, 43 136, 42 122" stroke="#eab308" strokeWidth="1.1" strokeLinejoin="round" />
                              <path d="M106 94 C109 118, 110 148, 106 178 L98 178 C97 154, 97 136, 98 122" stroke="#eab308" strokeWidth="1.1" strokeLinejoin="round" />
                              <path d="M27 154 C30 174, 31 198, 34 218 M113 154 C110 174, 109 198, 106 218" stroke="#38bdf8" strokeWidth="0.8" strokeOpacity="0.4" />
                              <rect x="45" y="176" width="50" height="36" rx="8" stroke="#eab308" strokeWidth="1.2" />
                              <rect x="49" y="180" width="42" height="28" rx="6" stroke="#38bdf8" strokeWidth="0.9" />
                              <path d="M48 218 L92 218 M49 224 L91 224 M50 230 L90 230" stroke="#38bdf8" strokeWidth="0.85" strokeOpacity="0.6" />
                              <path d="M58 216 L58 232 M66 216 L66 232 M74 216 L74 232 M82 216 L82 232" stroke="#38bdf8" strokeWidth="0.7" strokeOpacity="0.45" />
                              <path d="M28 228 C44 238, 96 238, 112 228 L112 242 C96 250, 44 250, 28 242 Z" stroke="#38bdf8" strokeWidth="1" />
                              <path d="M28 242 C44 250, 96 250, 112 242" stroke="#eab308" strokeWidth="1.4" />
                              <rect x="25" y="224" width="3.5" height="22" rx="1.5" stroke="#eab308" strokeWidth="1.2" />
                              <rect x="111.5" y="224" width="3.5" height="22" rx="1.5" stroke="#eab308" strokeWidth="1.2" />
                              <rect x="46" y="224" width="2.5" height="20" rx="1" stroke="#38bdf8" strokeWidth="1" />
                              <rect x="91.5" y="224" width="2.5" height="20" rx="1" stroke="#38bdf8" strokeWidth="1" />
                            </svg>
                          )}
                        </div>

                        <div className="flex flex-col justify-between gap-12 sm:gap-16">
                          {renderWheelPill('FR', false)}
                          {renderWheelPill('RR', false)}
                        </div>
                      </div>

                      {/* Bottom Row: RL & RR Corner Controls */}
                      <div className="grid grid-cols-2 gap-2 sm:gap-4">
                        <div className="flex justify-start">{renderCornerBox('RL')}</div>
                        <div className="flex justify-end">{renderCornerBox('RR')}</div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setTirePitModalRowId(null)}
                      className="w-full rounded-xl bg-[#eab308] px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer"
                    >
                      Concluído
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* CLONE STRATEGY TO ANOTHER CAR MODAL */}
          {cloneModalOpen && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
              onClick={() => setCloneModalOpen(false)}
            >
              <div
                className="w-full max-w-sm rounded-2xl border border-[#334155] bg-[#0f172a] p-5 shadow-2xl space-y-4"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-white">
                      Copiar Estratégia para Outro Carro
                    </h3>
                    <p className="mt-1 text-xs text-slate-400">
                      Origem: <strong className="text-amber-300">{activeCar.label}</strong> ({selectedCar.name})
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCloneModalOpen(false)}
                    className="text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <p className="text-[11px] leading-relaxed text-slate-300">
                  Escolha o carro de destino para copiar parâmetros de consumo, modelo e stints (você poderá ajustar os pilotos depois):
                </p>
                <div className="space-y-2">
                  {carOrder
                    .filter((id) => id !== activeCar.id)
                    .map((targetId) => {
                      const targetCar = cars[targetId];
                      if (!targetCar) return null;
                      const preset = CAR_SLOT_PRESETS[targetId] || CAR_SLOT_PRESETS['car-1'];
                      return (
                        <button
                          key={targetId}
                          type="button"
                          onClick={() => handleCloneCarStrategy(targetId)}
                          className="w-full flex items-center justify-between gap-2 rounded-xl border border-[#334155] bg-[#1e293b] px-3 py-2.5 text-left hover:border-amber-500/60 hover:bg-[#1e293b]/80 transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-2">
                            <span className={`h-2.5 w-2.5 rounded-full ${preset.dotClass}`} />
                            <span className="text-xs font-bold text-white">{targetCar.label}</span>
                          </div>
                          <span className="text-[10px] font-semibold text-amber-300">Copiar para cá →</span>
                        </button>
                      );
                    })}
                </div>
              </div>
            </div>
          )}

          {/* VISÃO GERAL FTR (TODOS OS CARROS) MODAL */}
          {overviewModalOpen && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-6 backdrop-blur-sm"
              onClick={() => setOverviewModalOpen(false)}
            >
              <div
                className="w-full max-w-6xl max-h-[90vh] flex flex-col rounded-2xl border border-[#334155] bg-[#0f172a] shadow-2xl overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between border-b border-[#334155] bg-[#1e293b] px-4 py-3 sm:px-5">
                  <div className="flex items-center gap-3">
                    <LayoutGrid className="h-5 w-5 shrink-0 text-[#eab308]" />
                    <CircuitTrackSvg
                      svgPath={selectedCircuit.svgPath}
                      spin3d={true}
                      className="hidden sm:block h-8 w-14 shrink-0 text-[#38bdf8]"
                    />
                    <div>
                      <h3 className="text-sm sm:text-base font-extrabold text-white">
                        Visão Geral FTR — Todos os Carros ({allCarsOverview.carSummaries.length})
                      </h3>
                      <p className="text-[11px] text-slate-400">
                        {selectedCircuit.flag} {selectedCircuit.name} • {eventConfig.championship} • Duração {eventConfig.raceDurationStr} • Modo{' '}
                        <span className="font-semibold text-slate-200">
                          {stintMode === 'race' ? 'Corrida' : 'Planejamento'}
                        </span>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOverviewModalOpen(false)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#334155] bg-[#0f172a] text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
                  {/* Alertas de Conflito de Piloto */}
                  {allCarsOverview.driverConflicts.length > 0 && (
                    <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 space-y-1">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-red-300">
                        <AlertTriangle className="h-4 w-4" />
                        <span>Conflito de Piloto em Múltiplos Carros</span>
                      </div>
                      {allCarsOverview.driverConflicts.map((c, idx) => (
                        <p key={`drv-conf-${idx}`} className="text-[11px] text-red-200">
                          <strong>{c.driver}</strong> escalado simultaneamente em{' '}
                          <strong>{c.carA}</strong> ({c.stintA}) e <strong>{c.carB}</strong> ({c.stintB}) entre{' '}
                          <span className="font-mono">
                            {formatMinutesToHHMM(c.startMin)}–{formatMinutesToHHMM(c.endMin)}
                          </span>
                          .
                        </p>
                      ))}
                    </div>
                  )}

                  {/* Resumo Lado a Lado dos Carros */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {allCarsOverview.carSummaries.map((s) => (
                      <div
                        key={s.id}
                        className={`rounded-xl border border-[#334155] border-l-4 ${s.preset.accentBorder} bg-[#1e293b]/80 p-3.5 space-y-2`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${s.preset.dotClass}`} />
                            <span className="text-xs font-extrabold text-white truncate">
                              {s.car.label}
                            </span>
                          </div>
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase ${s.classMeta.badgeClass}`}
                          >
                            {s.classMeta.label}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-slate-300">
                          <ManufacturerLogo brand={s.model.brand} size={20} />
                          <span className="truncate font-medium">{s.model.name}</span>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5 pt-1 text-center font-mono text-[11px]">
                          <div className="rounded bg-[#0f172a]/80 p-1.5">
                            <div className="text-[9px] font-sans uppercase text-slate-400">Stints</div>
                            <div className="font-bold text-white">{s.raceStints.length}</div>
                          </div>
                          <div className="rounded bg-[#0f172a]/80 p-1.5">
                            <div className="text-[9px] font-sans uppercase text-slate-400">Voltas</div>
                            <div className="font-bold text-[#22c55e]">{s.totalLaps}</div>
                          </div>
                          <div className="rounded bg-[#0f172a]/80 p-1.5">
                            <div className="text-[9px] font-sans uppercase text-slate-400">Pits</div>
                            <div className="font-bold text-amber-300">{s.pitCount}</div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveCarId(s.id);
                            setOverviewModalOpen(false);
                          }}
                          className="w-full rounded-lg border border-[#334155] bg-[#0f172a] py-1.5 text-[11px] font-bold text-slate-200 hover:border-amber-500/60 hover:text-amber-300 transition-colors cursor-pointer"
                        >
                          Abrir Estratégia deste Carro
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Comparativo de Pilotos por Stint (Lado a Lado) */}
                  <div className="rounded-xl border border-[#334155] bg-[#1e293b]/60 overflow-hidden">
                    <div className="border-b border-[#334155] bg-[#1e293b] px-4 py-2.5 flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-200">
                        Escala de Pilotos & Horários (Lado a Lado)
                      </span>
                      <span className="text-[10px] text-slate-400">
                        Horário de início → fim e duração do stint
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-[#334155] bg-[#0f172a]/60 text-[10px] uppercase text-slate-400">
                          <tr>
                            <th className="px-3 py-2 font-semibold">Stint</th>
                            {allCarsOverview.carSummaries.map((s) => (
                              <th key={`th-${s.id}`} className="px-3 py-2 font-bold text-slate-200">
                                <span className="inline-flex items-center gap-1.5">
                                  <span className={`h-2 w-2 rounded-full ${s.preset.dotClass}`} />
                                  <span>{s.car.label}</span>
                                </span>
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#334155]/60">
                          {Array.from({
                            length: Math.max(
                              0,
                              ...allCarsOverview.carSummaries.map((s) => s.raceStints.length)
                            ),
                          }).map((_, idx) => (
                            <tr key={`ov-stint-${idx}`} className="hover:bg-[#0f172a]/40">
                              <td className="px-3 py-2 font-mono font-bold text-slate-300 whitespace-nowrap">
                                Stint {String(idx + 1).padStart(2, '0')}
                              </td>
                              {allCarsOverview.carSummaries.map((s) => {
                                const row = s.raceStints[idx];
                                if (!row) {
                                  return (
                                    <td key={`cell-${s.id}-${idx}`} className="px-3 py-2 text-slate-600">
                                      —
                                    </td>
                                  );
                                }
                                return (
                                  <td key={`cell-${s.id}-${idx}`} className="px-3 py-2">
                                    <div className="flex flex-col gap-0.5">
                                      <div className="flex items-center gap-1.5">
                                        <span className="font-bold text-white">{row.driver}</span>
                                        <span className="font-mono text-[10px] text-slate-400">
                                          ({formatMinutesToHHMM(row.startMin)}–{formatMinutesToHHMM(row.endMin)})
                                        </span>
                                      </div>
                                      <div className="text-[10px] font-mono text-slate-400">
                                        {row.laps}v •{' '}
                                        {row.isLastStint ? (
                                          <span className="text-[#22c55e] font-semibold">🏁 Bandeira</span>
                                        ) : (
                                          <span className="text-amber-300">
                                            Box {formatMinutesToHHMM(row.endMin)} • {row.mfdTargetLabel} • Pit: {row.pitStationarySec.toFixed(1)}s
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Cronograma Unificado de Pitstops (Discord / Coordenação) */}
                  <div className="rounded-xl border border-[#334155] bg-[#1e293b]/60 overflow-hidden">
                    <div className="border-b border-[#334155] bg-[#1e293b] px-4 py-2.5 flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-200">
                        Ordem Cronológica de Pitstops (Coordenação Discord)
                      </span>
                      <span className="text-[10px] text-slate-400">
                        Alerta quando 2 carros param em janela ≤ 2,5 min
                      </span>
                    </div>
                    {allCarsOverview.pitEvents.length === 0 ? (
                      <div className="p-4 text-center text-xs text-slate-400">
                        Nenhum pitstop programado nesta duração de corrida.
                      </div>
                    ) : (
                      <div className="divide-y divide-[#334155]/50 max-h-64 overflow-y-auto">
                        {allCarsOverview.pitEvents.map((ev, idx) => (
                          <div
                            key={`pit-ev-${ev.carId}-${ev.stintLabel}-${idx}`}
                            className={`flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs ${ev.hasPitOverlap ? 'bg-amber-500/10' : ''
                              }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="font-mono font-bold text-amber-300">
                                {formatMinutesToHHMM(ev.pitTimeMin)}
                              </span>
                              <span className={`h-2 w-2 rounded-full ${ev.preset.dotClass}`} />
                              <span className="font-bold text-white">{ev.carLabel}</span>
                              <span className="text-slate-400">({ev.stintLabel} • {ev.driver})</span>
                            </div>
                            <div className="flex items-center gap-2 font-mono text-[11px]">
                              {ev.hasPitOverlap && (
                                <span className="rounded border border-amber-500/50 bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-sans font-bold uppercase text-amber-300">
                                  Janela Próxima
                                </span>
                              )}
                              <span className="text-emerald-300 font-bold">{ev.mfdTargetLabel}</span>
                              <span className="text-slate-300">{ev.scenarioLabel}</span>
                              <span className="text-slate-400">
                                Pit: {ev.stationarySec.toFixed(1)}s (+{ev.pitlaneLossSec}s)
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TIRE WEAR RULE-OF-THREE CALCULATOR MODAL */}
          {tireWearCalcOpen && (() => {
            const sims = Array.isArray(activeCar?.wearSimulations) ? activeCar.wearSimulations : [];
            const currentCalcRates = {};
            const calcLaps = Math.max(1, Number(wearCalcLaps) || 1);
            TIRE_CORNERS.forEach(({ key }) => {
              const inputVal = Number(wearCalcValues[key] ?? 0);
              const totalUsed =
                wearCalcMode === 'remaining'
                  ? Math.max(0, 100 - inputVal)
                  : Math.max(0, inputVal);
              currentCalcRates[key] = Math.round((totalUsed / calcLaps) * 100) / 100;
            });

            const avgRates = {};
            TIRE_CORNERS.forEach(({ key }) => {
              if (sims.length > 0) {
                const sum = sims.reduce((acc, s) => acc + (Number(s.perLap?.[key]) || 0), 0);
                avgRates[key] = Math.round((sum / sims.length) * 100) / 100;
              } else {
                avgRates[key] = currentCalcRates[key];
              }
            });

            const addWearSimulation = () => {
              const entry = {
                id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                driver: wearCalcDriver || 'ND',
                laps: calcLaps,
                perLap: currentCalcRates,
              };
              updateActiveCar((car) => ({
                ...car,
                wearSimulations: [...(car.wearSimulations || []), entry],
              }));
              showToast('Simulação adicionada à média!', 'success');
            };

            const deleteWearSimulation = (simId) => {
              updateActiveCar((car) => ({
                ...car,
                wearSimulations: (car.wearSimulations || []).filter((s) => s.id !== simId),
              }));
            };

            return (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
                onClick={() => setTireWearCalcOpen(false)}
              >
                <div
                  className="flex max-h-[90vh] w-full max-w-md flex-col rounded-2xl border border-[#334155] bg-[#0f172a] shadow-2xl overflow-hidden"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between border-b border-[#334155] bg-[#1e293b] px-4 py-3 shrink-0">
                    <div className="flex items-center gap-2">
                      <Calculator className="h-4 w-4 text-[#eab308]" />
                      <div>
                        <h3 className="text-sm font-bold text-white">
                          Calculadora de Desgaste (Média)
                        </h3>
                        <p className="text-[11px] text-slate-400">
                          Registre várias simulações para calcular a média do carro
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTireWearCalcOpen(false)}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#334155] bg-[#0f172a] text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="p-4 space-y-3.5 overflow-y-auto">
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="mb-1 block text-[10px] font-semibold uppercase text-slate-400">
                          Piloto
                        </label>
                        <select
                          value={wearCalcDriver}
                          onChange={(e) => setWearCalcDriver(e.target.value)}
                          className="w-full rounded-lg border border-[#334155] bg-[#1e293b] px-2 py-2 text-xs font-bold text-white focus:border-[#eab308] focus:outline-none cursor-pointer"
                        >
                          {DRIVERS.filter((d) => d !== 'ND').map((drv) => (
                            <option key={`wc-drv-${drv}`} value={drv}>
                              {drv.split(' ')[0]}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] font-semibold uppercase text-slate-400">
                          Voltas
                        </label>
                        <FreeNumericInput
                          min={1}
                          allowDecimal={false}
                          value={wearCalcLaps}
                          onCommit={(val) => setWearCalcLaps(Math.max(1, val))}
                          className="w-full rounded-lg border border-[#334155] bg-[#1e293b] px-2.5 py-2 text-sm font-mono font-bold text-white focus:border-[#eab308] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] font-semibold uppercase text-slate-400">
                          Leitura
                        </label>
                        <div className="grid grid-cols-2 gap-1 rounded-lg border border-[#334155] bg-[#1e293b] p-1">
                          <button
                            type="button"
                            onClick={() => setWearCalcMode('remaining')}
                            className={`rounded-md px-1.5 py-1.5 text-[10px] font-bold transition-colors cursor-pointer ${wearCalcMode === 'remaining'
                              ? 'bg-[#eab308] text-slate-950'
                              : 'text-slate-400 hover:text-white'
                              }`}
                          >
                            Rest%
                          </button>
                          <button
                            type="button"
                            onClick={() => setWearCalcMode('used')}
                            className={`rounded-md px-1.5 py-1.5 text-[10px] font-bold transition-colors cursor-pointer ${wearCalcMode === 'used'
                              ? 'bg-[#eab308] text-slate-950'
                              : 'text-slate-400 hover:text-white'
                              }`}
                          >
                            Gast%
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {TIRE_CORNERS.map(({ key }) => {
                        const perLap = currentCalcRates[key];
                        const estEnd = Math.max(0, Math.round(100 - telemetry.maxStintLaps * perLap));

                        return (
                          <div
                            key={`calc-${key}`}
                            className="rounded-xl border border-[#334155] bg-[#1e293b]/70 p-2.5 flex flex-col gap-1.5"
                          >
                            <label className="text-center font-mono text-xs font-extrabold text-white">
                              {key}
                            </label>
                            <FreeNumericInput
                              min={0}
                              max={100}
                              allowDecimal={true}
                              value={wearCalcValues[key] ?? 0}
                              onCommit={(val) =>
                                setWearCalcValues((prev) => ({ ...prev, [key]: Math.min(100, val) }))
                              }
                              className="w-full rounded-md border border-[#334155] bg-[#0f172a] px-2 py-1.5 text-center text-sm font-mono font-bold text-slate-100 focus:border-[#eab308] focus:outline-none"
                            />
                            <div className="text-center font-mono text-[10px] text-amber-300 font-bold">
                              {perLap.toFixed(2)}%/v
                            </div>
                            <div className={`text-center font-mono text-[9.5px] ${getTireTextColor(estEnd)}`}>
                              Stint: ~{estEnd}%
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={addWearSimulation}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-2 text-xs font-bold text-sky-300 hover:bg-sky-500/25 transition-colors cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Registrar Simulação na Média
                    </button>

                    {sims.length > 0 && (
                      <div className="rounded-xl border border-[#334155] bg-[#1e293b]/50 p-3 space-y-2">
                        <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-300">
                          <span>Simulações Registradas ({sims.length})</span>
                          <span className="text-emerald-400">Média Automática</span>
                        </div>
                        <div className="max-h-32 overflow-y-auto space-y-1.5 pr-0.5">
                          {sims.map((sim, idx) => (
                            <div
                              key={sim.id}
                              className="flex items-center justify-between gap-2 rounded-lg border border-[#334155]/80 bg-[#0f172a]/80 px-2.5 py-1.5 text-[10px] font-mono"
                            >
                              <div className="min-w-0 truncate text-slate-200">
                                <span className="font-bold text-amber-300">#{idx + 1}</span>{' '}
                                <span className="font-sans font-semibold text-white">
                                  {String(sim.driver || 'ND').split(' ')[0]}
                                </span>{' '}
                                <span className="text-slate-400">({sim.laps}v)</span>:{' '}
                                <span className="text-slate-300">
                                  {Number(sim.perLap?.FL || 0).toFixed(2)} /{' '}
                                  {Number(sim.perLap?.FR || 0).toFixed(2)} /{' '}
                                  {Number(sim.perLap?.RL || 0).toFixed(2)} /{' '}
                                  {Number(sim.perLap?.RR || 0).toFixed(2)}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => deleteWearSimulation(sim.id)}
                                title="Excluir simulação"
                                className="shrink-0 rounded p-1 text-slate-400 hover:bg-red-500/15 hover:text-red-300 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                        <div className="grid grid-cols-4 gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 p-2 text-center font-mono">
                          {TIRE_CORNERS.map(({ key }) => (
                            <div key={`avg-${key}`}>
                              <div className="text-[9px] text-slate-400">{key} Média</div>
                              <div className="text-[11px] font-extrabold text-emerald-300">
                                {avgRates[key].toFixed(2)}%
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setTireWearCalcOpen(false)}
                        className="rounded-lg border border-[#334155] bg-[#1e293b] px-3 py-2 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          handleParamChange('tireWearPerLapPct', avgRates);
                          setTireWearCalcOpen(false);
                          showToast(
                            sims.length > 0
                              ? `Média de ${sims.length} simulação(ões) aplicada!`
                              : 'Desgaste por volta calculado e aplicado!',
                            'success'
                          );
                        }}
                        className="rounded-lg bg-[#eab308] px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer"
                      >
                        {sims.length > 0 ? 'Aplicar Média' : 'Aplicar nos Parâmetros'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* CAR LINEUP DRIVER FILTER MODAL */}
          {carLineupModalOpen && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
              onClick={() => setCarLineupModalOpen(false)}
            >
              <div
                className="w-full max-w-md rounded-2xl border border-[#334155] bg-[#0f172a] shadow-2xl overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between border-b border-[#334155] bg-[#1e293b] px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-[#eab308]" />
                    <div>
                      <h3 className="text-sm font-bold text-white">
                        Pilotos do Carro — {activeCar.label}
                      </h3>
                      <p className="text-[11px] text-slate-400">
                        Selecione até 6 pilotos para filtrar a lista nos stints (
                        {activeCar.selectedDrivers?.length || 0}/6)
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCarLineupModalOpen(false)}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#334155] bg-[#0f172a] text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="p-4 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[55vh] overflow-y-auto pr-1">
                    {DRIVERS.filter((d) => d !== 'ND').map((driverName) => {
                      const isSelected = (activeCar.selectedDrivers || []).includes(driverName);
                      return (
                        <button
                          key={`lineup-${driverName}`}
                          type="button"
                          onClick={() => toggleCarLineupDriver(driverName)}
                          className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-all cursor-pointer ${isSelected
                            ? 'border-amber-500 bg-amber-500/15 text-white'
                            : 'border-[#334155] bg-[#1e293b]/70 text-slate-300 hover:border-slate-500'
                            }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <DriverAvatar90s driver={driverName} size={28} />
                            <span className="truncate text-xs font-bold">{driverName}</span>
                          </div>
                          <span
                            className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-[11px] font-bold ${isSelected
                              ? 'border-amber-400 bg-[#eab308] text-slate-950'
                              : 'border-[#334155] bg-[#0f172a] text-transparent'
                              }`}
                          >
                            <Check className="h-3.5 w-3.5" />
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#334155]">
                    <button
                      type="button"
                      onClick={() =>
                        updateActiveCar((car) => ({
                          ...car,
                          selectedDrivers: [],
                        }))
                      }
                      className="rounded-lg border border-[#334155] bg-[#1e293b] px-3 py-1.5 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
                    >
                      Mostrar Todos
                    </button>
                    <button
                      type="button"
                      onClick={() => setCarLineupModalOpen(false)}
                      className="rounded-lg bg-[#eab308] px-4 py-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer"
                    >
                      Concluído
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {fuelInfoModalOpen && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
              onClick={() => setFuelInfoModalOpen(false)}
            >
              <div
                className="w-full max-w-md rounded-2xl border border-[#334155] bg-[#0f172a] shadow-2xl overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between border-b border-[#334155] bg-[#1e293b] px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Zap className="h-4 w-4 text-[#eab308]" />
                    <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                      {telemetry.isElms ? 'Autonomia (ELMS)' : 'Fuel Ratio & Autonomia'}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFuelInfoModalOpen(false)}
                    className="rounded-lg p-1 text-slate-400 hover:bg-slate-700 hover:text-white cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="p-4 space-y-3 text-xs text-slate-300">
                  <div className="grid grid-cols-2 gap-3">
                    {!telemetry.isElms ? (
                      <div className="rounded-lg border border-[#334155] bg-[#1e293b]/70 p-3">
                        <div className="text-[11px] text-slate-400">Fuel Ratio</div>
                        <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-white">
                          {telemetry.fuelRatio.toFixed(2)}
                          <span className="ml-1 text-xs font-normal text-amber-400">L/%</span>
                        </div>
                        <div className="mt-0.5 text-[10px] text-slate-400">
                          {params.fuelPerLapL}L ÷ {params.virtualEnergyPerLapPct}%
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-lg border border-[#334155] bg-[#1e293b]/70 p-3">
                        <div className="text-[11px] text-slate-400">Tanque / Consumo</div>
                        <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-white">
                          {params.tankCapacityL}
                          <span className="ml-1 text-xs font-normal text-amber-400">L</span>
                        </div>
                        <div className="mt-0.5 text-[10px] text-slate-400">
                          {params.fuelPerLapL} L/volta
                        </div>
                      </div>
                    )}
                    <div className="rounded-lg border border-[#334155] bg-[#1e293b]/70 p-3">
                      <div className="text-[11px] text-slate-400">Autonomia Máx / Stint</div>
                      <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-[#22c55e]">
                        {telemetry.maxStintLaps}
                        <span className="ml-1 text-xs font-normal text-emerald-300">voltas</span>
                      </div>
                      <div className="mt-0.5 text-[10px] font-mono text-slate-400 tabular-nums">
                        ~{telemetry.maxStintMin.toFixed(1)} min / stint
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg border border-[#334155] bg-[#1e293b]/60 p-3 space-y-2 font-mono text-[11px] tabular-nums">
                    <div className="flex items-center justify-between text-slate-300">
                      {telemetry.isElms ? (
                        <span>Tanque: {telemetry.maxLapsByFuel}v</span>
                      ) : (
                        <span>Energia 100%: {telemetry.maxLapsByEnergy}v</span>
                      )}
                      <span className="font-bold text-white">{raceStintCount} stints</span>
                    </div>
                    <div className="flex items-center justify-between border-t border-[#334155]/70 pt-2">
                      <span>
                        Voltas: <strong className="text-white">{fuelSaveInsights.minRaceLaps}v</strong> /{' '}
                        <strong className="text-emerald-300">Safe {fuelSaveInsights.safeRaceLaps}v</strong>
                      </span>
                      <span>Relógio Últ. Volta: {fuelSaveInsights.raceClockAtLastLapSec}s</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>
                        Total Safe: <strong className="text-white">{fuelSaveInsights.safeTotalFuelL}L</strong>
                        {!telemetry.isElms && (
                          <> / <strong className="text-sky-300">{fuelSaveInsights.safeTotalEnergyPct}% VE</strong></>
                        )}
                      </span>
                      {fuelSaveInsights.savedStops > 0 && (
                        <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-bold text-emerald-300 border border-emerald-500/30">
                          -{fuelSaveInsights.savedStops} pit
                        </span>
                      )}
                    </div>
                    <div className="border-t border-[#334155]/70 pt-2">
                      <div className="text-[10px] font-sans font-bold uppercase tracking-wider text-emerald-400">
                        Tank Maximizer (+1v → {fuelSaveInsights.targetStintLaps}v/stint)
                      </div>
                      <div className="mt-0.5 text-slate-200">
                        Meta: <strong>{fuelSaveInsights.targetFuelPerLapL.toFixed(2)} L/v</strong>
                        {!telemetry.isElms && (
                          <> • <strong className="text-sky-300">{fuelSaveInsights.targetEnergyPerLapPct.toFixed(2)}%/v</strong></>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setFuelInfoModalOpen(false)}
                      className="rounded-lg bg-[#eab308] px-4 py-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer"
                    >
                      Entendido
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {pitInfoModalOpen && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
              onClick={() => setPitInfoModalOpen(false)}
            >
              <div
                className="w-full max-w-md rounded-2xl border border-[#334155] bg-[#0f172a] shadow-2xl overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between border-b border-[#334155] bg-[#1e293b] px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Wrench className="h-4 w-4 text-[#eab308]" />
                    <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                      Tempos de Pitstop LMU
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPitInfoModalOpen(false)}
                    className="rounded-lg p-1 text-slate-400 hover:bg-slate-700 hover:text-white cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="p-4 space-y-3 text-xs text-slate-300 leading-relaxed">
                  <div className="rounded-lg border border-[#334155] bg-[#1e293b]/70 p-3 space-y-2">
                    <p>
                      <strong className="text-[#eab308]">Abastecimento / Energia:</strong> O tempo para encher o tanque de <strong className="text-white">0% até 100% de energia</strong> é de <strong className="text-white">30s</strong> (vazão aproximada de <strong className="text-white">3,33%/s</strong>).
                    </p>
                    <p>
                      <strong className="text-[#eab308]">Troca de pneus:</strong> A troca dos <strong className="text-white">4 pneus</strong> leva <strong className="text-white">13s</strong> (pneus sequenciais: <strong className="text-white">6,5s</strong>).
                    </p>
                    <p>
                      <strong className="text-[#eab308]">Troca de piloto:</strong> <strong className="text-white">25s</strong> (ocorre em paralelo ao abastecimento).
                    </p>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setPitInfoModalOpen(false)}
                      className="rounded-lg bg-[#eab308] px-4 py-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer"
                    >
                      Entendido
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* MOBILE FLOATING PILL NAVIGATION BAR (< 768px) */}
          {!isPinLocked && (
            <nav
              aria-label="Navegação principal mobile"
              style={{ bottom: 'calc(20px + env(safe-area-inset-bottom, 0px))' }}
              className="md:hidden fixed left-1/2 -translate-x-1/2 z-50 flex w-[92%] max-w-[420px] items-center justify-between rounded-full border border-slate-500/70 bg-slate-800/95 px-3 py-1.5 backdrop-blur-xl ring-1 ring-white/10 shadow-[0_12px_36px_rgba(0,0,0,0.95),0_0_20px_rgba(234,179,8,0.12)]"
            >
              {[
                {
                  id: 'params',
                  label: 'Parâmetros de Corrida',
                  shortLabel: 'Ajustes',
                  active: mobilePage === 0,
                  onClick: () => goToMobilePage(0),
                  renderIcon: (active) => (
                    <SlidersHorizontal
                      className="h-5 w-5"
                      strokeWidth={2}
                    />
                  ),
                },
                {
                  id: 'stints',
                  label: 'Stints',
                  shortLabel: 'Stints',
                  active: mobilePage === 1,
                  onClick: () => goToMobilePage(1),
                  renderIcon: (active) => (
                    <svg
                      viewBox="0 0 24 24"
                      className="h-5 w-5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M5 21V4" />
                      <path
                        d="M5 4h13l-1.5 4.5L18 13H5"
                        fill={active ? 'currentColor' : 'none'}
                        fillOpacity={active ? 0.25 : 0}
                      />
                      <rect x="6" y="5" width="3" height="2.5" fill="currentColor" stroke="none" />
                      <rect x="12" y="5" width="3" height="2.5" fill="currentColor" stroke="none" />
                      <rect x="9" y="7.5" width="3" height="2.5" fill="currentColor" stroke="none" />
                      <rect x="6" y="10" width="3" height="2.5" fill="currentColor" stroke="none" />
                      <rect x="12" y="10" width="3" height="2.5" fill="currentColor" stroke="none" />
                    </svg>
                  ),
                },
                {
                  id: 'tires',
                  label: 'Gerenciamento de Pneus',
                  shortLabel: 'Pneus',
                  active: mobilePage === 2 && mobileNavSection !== 'calendar',
                  badge: Math.max(0, remainingTiresCount),
                  onClick: () => {
                    setMobileNavSection('tires');
                    goToMobilePage(2);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  },
                  renderIcon: () => (
                    <svg
                      viewBox="0 0 24 24"
                      className="h-5 w-5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <circle cx="12" cy="12" r="9" />
                      <circle cx="12" cy="12" r="5" />
                      <circle cx="12" cy="12" r="1.5" />
                      <path d="M12 7v3.5M12 13.5V17M7 12h3.5M13.5 12H17" />
                    </svg>
                  ),
                },
                {
                  id: 'calendar',
                  label: 'Calendário',
                  shortLabel: 'Agenda',
                  active: mobilePage === 2 && mobileNavSection === 'calendar',
                  onClick: () => {
                    setMobileNavSection('calendar');
                    goToMobilePage(2);
                    window.scrollTo({ top: 0, behavior: 'auto' });
                  },
                  renderIcon: () => <Calendar className="h-5 w-5" strokeWidth={2} />,
                },
                {
                  id: 'ranking',
                  label: 'Ranking de Pilotos',
                  shortLabel: 'Ranking',
                  active: mobilePage === 3,
                  onClick: () => goToMobilePage(3),
                  renderIcon: () => (
                    <svg
                      viewBox="0 0 24 24"
                      className="h-5 w-5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <rect x="3" y="13" width="5" height="7" rx="0.8" />
                      <rect x="9.5" y="7" width="5" height="13" rx="0.8" />
                      <rect x="16" y="15" width="5" height="5" rx="0.8" />
                      <path d="M12 10v3" strokeWidth={1.6} />
                    </svg>
                  ),
                },
                {
                  id: 'endurances',
                  label: 'Histórico de Endurances',
                  shortLabel: 'Histórico',
                  active: mobilePage === 4,
                  onClick: () => goToMobilePage(4),
                  renderIcon: () => <Trophy className="h-5 w-5" strokeWidth={2} />,
                },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-label={item.label}
                  aria-current={item.active ? 'page' : undefined}
                  onClick={item.onClick}
                  className={`relative flex min-h-[44px] min-w-[44px] flex-col items-center justify-center rounded-full transition-all duration-200 active:scale-90 cursor-pointer ${item.active
                    ? 'text-[#eab308] drop-shadow-[0_0_10px_rgba(234,179,8,0.65)]'
                    : 'text-[#94a3b8] hover:text-slate-200'
                    }`}
                >
                  <span className="relative inline-flex items-center justify-center">
                    {item.renderIcon(item.active)}
                    {item.badge !== undefined && (
                      <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#22c55e] px-1 font-mono text-[9px] font-extrabold tabular-nums text-slate-950 shadow">
                        {item.badge}
                      </span>
                    )}
                  </span>
                  <span className="mt-1 text-[9px] font-bold leading-none tracking-tight">
                    {item.shortLabel}
                  </span>
                  <span
                    className={`mt-0.5 h-1 w-1 rounded-full transition-all duration-200 ${item.active
                      ? 'bg-[#eab308] opacity-100 shadow-[0_0_6px_rgba(234,179,8,0.9)]'
                      : 'opacity-0'
                      }`}
                  />
                </button>
              ))}
            </nav>
          )}

          {/* WHATSAPP EXPORT OPTIONS MODAL */}
          {whatsAppExportModalOpen && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
              onClick={() => setWhatsAppExportModalOpen(false)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-sm rounded-2xl border border-[#334155] bg-[#0f172a] p-5 shadow-2xl space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Copy className="h-4 w-4 text-[#eab308]" />
                    <h3 className="text-sm font-bold text-white">Exportar para WhatsApp</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setWhatsAppExportModalOpen(false)}
                    className="rounded-lg border border-[#334155] bg-[#1e293b] p-1 text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <p className="text-[11px] text-slate-400">
                  Escolha o formato do resumo para copiar e enviar no grupo:
                </p>
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => handleCopyWhatsApp('summary')}
                    className="w-full text-left rounded-xl border border-[#334155] bg-[#1e293b]/80 p-3 hover:border-amber-500/60 hover:bg-[#1e293b] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-bold text-white">1. Cronograma Padrão</div>
                    <div className="mt-0.5 text-[11px] text-slate-400">
                      Stints, horários, pilotos, voltas e alvos de pit MFD (sem pneus usados no final).
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyWhatsApp('tires')}
                    className="w-full text-left rounded-xl border border-[#334155] bg-[#1e293b]/80 p-3 hover:border-emerald-500/60 hover:bg-[#1e293b] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-bold text-emerald-300">2. Piloto & Desgaste de Pneus</div>
                    <div className="mt-0.5 text-[11px] text-slate-400">
                      Focado no piloto de cada stint com pneus de início e desgaste final (real ou estimado).
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyWhatsApp('laps')}
                    className="w-full text-left rounded-xl border border-[#334155] bg-[#1e293b]/80 p-3 hover:border-sky-500/60 hover:bg-[#1e293b] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-bold text-sky-300">3. Stints por Volta (Início → Fim)</div>
                    <div className="mt-0.5 text-[11px] text-slate-400">
                      Focado em mostrar exatamente de qual volta até qual volta vai cada stint.
                    </div>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* DESKTOP DRIVER RANKING MODAL */}
          {showRaceRankingModal && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
              onClick={() => setShowRaceRankingModal(false)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-2xl border border-[#334155] bg-[#0f172a] shadow-2xl overflow-hidden"
              >
                <div className="flex items-center justify-between gap-2 border-b border-[#334155] bg-[#1e293b] px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Trophy className="h-4 w-4 text-[#eab308]" />
                    <div>
                      <h3 className="text-sm font-bold text-white">
                        {desktopRankingTab === 'drivers'
                          ? 'Ranking de Pilotos (Histórico)'
                          : 'Histórico de Endurances'}
                      </h3>
                      <p className="text-[11px] text-slate-400">
                        {desktopRankingTab === 'drivers'
                          ? 'Toque no piloto para ver os endurances e posições'
                          : 'Toque no endurance para ver quem pilotou'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="inline-flex rounded-lg border border-[#334155] bg-[#0f172a] p-0.5 text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => setDesktopRankingTab('drivers')}
                        className={`rounded-md px-2.5 py-1 cursor-pointer ${desktopRankingTab === 'drivers'
                          ? 'bg-[#eab308] text-slate-950'
                          : 'text-slate-400 hover:text-white'
                          }`}
                      >
                        Pilotos
                      </button>
                      <button
                        type="button"
                        onClick={() => setDesktopRankingTab('races')}
                        className={`rounded-md px-2.5 py-1 cursor-pointer ${desktopRankingTab === 'races'
                          ? 'bg-[#22c55e] text-slate-950'
                          : 'text-slate-400 hover:text-white'
                          }`}
                      >
                        Endurances ({(raceHistory?.races || []).length})
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowRaceRankingModal(false)}
                      className="rounded-lg border border-[#334155] bg-[#0f172a] p-1 text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="p-4 space-y-2 overflow-y-auto">
                  {desktopRankingTab === 'races' ? (
                    (raceHistory?.races || []).length === 0 ? (
                      <div className="rounded-xl border border-dashed border-[#334155] bg-[#1e293b]/50 p-6 text-center text-xs text-slate-400">
                        Nenhum endurance registrado ainda no <strong>Modo Corrida</strong>.
                      </div>
                    ) : (
                      [...(raceHistory?.races || [])]
                        .sort((a, b) => {
                          const yA = parseInt(String(a.date || '').slice(0, 4), 10) || 2026;
                          const yB = parseInt(String(b.date || '').slice(0, 4), 10) || 2026;
                          if (yB !== yA) return yB - yA;
                          return (
                            getFinishPositionSortRank(a.position) -
                            getFinishPositionSortRank(b.position)
                          );
                        })
                        .map((race, idx, arr) => {
                          const raceYear = String(race.date || '').slice(0, 4) || '2026';
                          const prevYear = idx > 0 ? String(arr[idx - 1].date || '').slice(0, 4) || '2026' : raceYear;
                          const fmtDate = (iso) => {
                            if (!iso || !iso.includes('-')) return iso || '—';
                            const [y, m, d] = iso.split('-');
                            return `${d}/${m}/${y}`;
                          };
                          const raceDrivers = Array.isArray(race.drivers) ? race.drivers : [];
                          const computedTotalLaps =
                            raceDrivers.length > 0
                              ? raceDrivers.reduce((acc, d) => acc + (Number(d.laps) || 0), 0)
                              : Number(race.totalLaps) || 0;
                          return (
                            <React.Fragment key={`desk-endurance-${race.id}`}>
                              {idx > 0 && raceYear !== prevYear && (
                                <div className="flex items-center gap-2 py-1">
                                  <div className="h-px flex-1 bg-[#334155]" />
                                  <span className="font-mono text-[10px] font-bold tracking-wider text-slate-400">
                                    {raceYear}
                                  </span>
                                  <div className="h-px flex-1 bg-[#334155]" />
                                </div>
                              )}
                              <button
                                type="button"
                                onClick={() => setSelectedEnduranceRace(race)}
                                className="w-full text-left flex items-center justify-between gap-3 rounded-xl border border-[#334155] bg-[#1e293b]/80 px-3.5 py-2.5 hover:border-emerald-500/50 transition-colors cursor-pointer"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <span
                                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-extrabold ${getFinishPositionBadgeClass(
                                      race.position
                                    )}`}
                                  >
                                    {formatFinishPositionLabel(race.position)}
                                  </span>
                                  <div className="min-w-0">
                                    <div className="truncate text-xs font-bold text-white">
                                      {race.circuit}
                                    </div>
                                    <div className="text-[11px] font-mono text-slate-400">
                                      {fmtDate(race.date)} {race.carLabel ? `• ${race.carLabel}` : ''}
                                    </div>
                                  </div>
                                </div>
                                <div className="text-right shrink-0">
                                  <div className="font-mono text-sm font-extrabold text-[#22c55e]">
                                    {raceDrivers.length} pil.
                                  </div>
                                  <div className="font-mono text-[10px] text-slate-400">
                                    {computedTotalLaps} voltas
                                  </div>
                                </div>
                              </button>
                            </React.Fragment>
                          );
                        })
                    )
                  ) : savedRaceRanking.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#334155] bg-[#1e293b]/50 p-6 text-center text-xs text-slate-400">
                      Nenhuma corrida gravada ainda. No <strong>Modo Corrida</strong>, clique em <strong>Finalizar Corrida (Gravar)</strong> abaixo dos stints.
                    </div>
                  ) : (
                    savedRaceRanking.map((item, idx) => {
                      const bdayInfo = getUpcomingBirthdayInfo(
                        raceHistory?.driverProfiles?.[item.driver]?.birthDate
                      );
                      return (
                        <button
                          type="button"
                          key={`desk-rank-hist-${item.driver}`}
                          onClick={() => setSelectedRankingDriver(item.driver)}
                          className={`w-full text-left flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3 transition-colors cursor-pointer ${bdayInfo
                            ? 'border-pink-500/60 bg-gradient-to-r from-pink-500/15 via-amber-500/10 to-[#1e293b]/90 hover:border-pink-400'
                            : 'border-[#334155] bg-[#1e293b]/80 hover:border-amber-500/50'
                            }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono text-xs font-extrabold ${idx === 0
                                ? 'bg-amber-500/20 text-[#eab308] border border-amber-500/40'
                                : idx === 1
                                  ? 'bg-slate-400/20 text-slate-200 border border-slate-400/40'
                                  : idx === 2
                                    ? 'bg-orange-500/20 text-orange-300 border border-orange-500/40'
                                    : 'bg-slate-800 text-slate-400'
                                }`}
                            >
                              {idx + 1}
                            </span>
                            <div className="relative inline-block shrink-0 mr-1 mb-0.5">
                              <DriverAvatar90s driver={item.driver} size={46} />
                              {item.driver && item.driver !== 'ND' && (
                                <span className="pointer-events-none absolute -top-1 -right-2 flex flex-col items-center gap-0.5 rounded bg-[#0f172a]/90 p-0.5 border border-slate-700/80 shadow">
                                  <span className="text-[9px] leading-none">🇧🇷</span>
                                  {DRIVER_STATE_MAP[item.driver] && (
                                    <BrazilStateFlagSvg
                                      stateCode={DRIVER_STATE_MAP[item.driver].code}
                                      width={14}
                                      height={9}
                                    />
                                  )}
                                </span>
                              )}
                              {getDriverTla(item.driver) && (
                                <span className="pointer-events-none absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded-[3px] border border-amber-400/55 bg-[#09101c]/95 px-1.5 py-[1px] font-mono text-[8.5px] font-black leading-none tracking-[0.14em] text-[#facc15] shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                                  {getDriverTla(item.driver)}
                                </span>
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center flex-wrap gap-1.5">
                                <span className="truncate text-xs font-bold text-white">{item.driver}</span>
                                {bdayInfo && (
                                  <span className="inline-flex items-center rounded-full border border-pink-400/50 bg-pink-500/20 px-1.5 py-0.5 text-[9px] font-extrabold text-pink-200">
                                    {bdayInfo.isToday
                                      ? '🎂 Hoje!'
                                      : bdayInfo.diffDays === 1
                                        ? '🎂 Amanhã!'
                                        : `🎂 ${bdayInfo.diffDays}d (${bdayInfo.dayMonth})`}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center flex-wrap text-[11px] font-mono text-slate-400">
                                <span>
                                  {item.stints} {item.stints === 1 ? 'stint' : 'stints'}
                                </span>
                                <DriverBioBadges driver={item.driver} raceHistory={raceHistory} />
                              </div>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-mono text-lg font-extrabold tabular-nums text-[#eab308]">
                              {item.laps}
                            </div>
                            <div className="text-[10px] uppercase tracking-wider text-slate-500">
                              voltas
                            </div>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 4-TIRE END WEAR DIRECT KEYPAD MODAL */}
          {tiresEndModalTarget && (() => {
            const targetRow = enrichedSchedule.find((r) =>
              tiresEndModalTarget.type === 'race'
                ? r.type === 'race' && r.stintNum === tiresEndModalTarget.stintNum
                : r.type === tiresEndModalTarget.type
            );
            const currentEnd = targetRow?.tiresEnd || { FL: 70, FR: 70, RL: 70, RR: 70 };
            return (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
                onClick={() => setTiresEndModalTarget(null)}
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-sm rounded-2xl border border-[#334155] bg-[#0f172a] p-4 shadow-2xl space-y-4"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-[#334155] pb-2.5">
                    <div className="flex items-center gap-2">
                      <Disc className="h-4 w-4 text-amber-400" />
                      <div>
                        <h3 className="text-sm font-bold text-white">
                          Desgaste Fim — {tiresEndModalTarget.label}
                        </h3>
                        <p className="text-[11px] text-slate-400">
                          Toque em cada pneu para digitar a % restante
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTiresEndModalTarget(null)}
                      className="rounded-lg border border-[#334155] bg-[#1e293b] p-1 text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    {TIRE_CORNERS.map(({ key, label }) => {
                      const val = Math.min(100, Math.max(0, Number(currentEnd[key]) || 0));
                      const tireId = targetRow?.endTireMeta?.[key]?.tireId;
                      return (
                        <div
                          key={`modal-end-${key}`}
                          className="rounded-xl border border-[#334155] bg-[#1e293b]/80 p-3 space-y-1.5"
                        >
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-bold text-slate-200">
                              {key} {tireId || ''}
                            </span>
                            <span className="text-[10px] text-slate-400 truncate max-w-[85px]">
                              {label}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <FreeNumericInput
                              min={0}
                              max={100}
                              allowDecimal={false}
                              value={val}
                              onCommit={(nextVal) => {
                                if (tiresEndModalTarget.type === 'race') {
                                  updateRaceStintTire(
                                    tiresEndModalTarget.stintNum,
                                    'tiresEnd',
                                    key,
                                    nextVal
                                  );
                                } else {
                                  updatePreSessionTire(
                                    tiresEndModalTarget.type,
                                    'tiresEnd',
                                    key,
                                    nextVal
                                  );
                                }
                              }}
                              className={`w-full rounded-lg border px-2.5 py-2 text-center text-base font-mono font-extrabold tabular-nums focus:outline-none cursor-pointer ${getTireBadgeClasses(
                                val
                              )}`}
                            />
                            <span className="text-xs font-mono font-bold text-slate-400">%</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => setTiresEndModalTarget(null)}
                    className="w-full rounded-xl bg-[#eab308] py-2 text-xs font-extrabold uppercase tracking-wider text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer"
                  >
                    Concluído
                  </button>
                </div>
              </div>
            );
          })()}

          {/* DRIVER RACE HISTORY DETAILS MODAL */}
          {selectedRankingDriver && (() => {
            const entries = raceHistory?.driverEntries?.[selectedRankingDriver] || [];
            const trophies = raceHistory?.driverTrophies?.[selectedRankingDriver] || [];
            const rankIdx = savedRaceRanking.findIndex((d) => d.driver === selectedRankingDriver);
            const rankPos = rankIdx >= 0 ? rankIdx + 1 : null;
            const totalStats =
              rankIdx >= 0
                ? savedRaceRanking[rankIdx]
                : { laps: 0, stints: 0 };
            const stateInfo = DRIVER_STATE_MAP[selectedRankingDriver];
            const fmtDate = (iso) => {
              if (!iso || !iso.includes('-')) return iso || '—';
              const [y, m, d] = iso.split('-');
              return `${d}/${m}/${y}`;
            };
            const handleSaveTrophy = (e) => {
              e.preventDefault();
              if (!trophyDraft.eventName.trim()) return;
              const payload = {
                id: editingTrophyId || `trophy-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                eventName: trophyDraft.eventName.trim(),
                position: trophyDraft.position.trim() || 'Participação',
                date: trophyDraft.date.trim(),
                category: trophyDraft.category.trim(),
                simulator: trophyDraft.simulator.trim() || 'LMU',
                photoDataUrl: trophyDraft.photoDataUrl || '',
              };
              setRaceHistory((prev) => {
                const currentMap = prev?.driverTrophies || {};
                const currentList = currentMap[selectedRankingDriver] || [];
                const nextList = editingTrophyId
                  ? currentList.map((item) => (item.id === editingTrophyId ? payload : item))
                  : [payload, ...currentList];
                return {
                  ...prev,
                  driverTrophies: {
                    ...currentMap,
                    [selectedRankingDriver]: nextList,
                  },
                };
              });
              setTrophyDraft({
                eventName: '',
                position: '',
                date: '',
                category: '',
                simulator: 'LMU',
                photoDataUrl: '',
              });
              setEditingTrophyId(null);
              setShowAddTrophyForm(false);
            };
            const handleEditTrophy = (trophy) => {
              setEditingTrophyId(trophy.id);
              setTrophyDraft({
                eventName: trophy.eventName || '',
                position: trophy.position || '',
                date: trophy.date || '',
                category: trophy.category || '',
                simulator: trophy.simulator || 'LMU',
                photoDataUrl: trophy.photoDataUrl || '',
              });
              setShowAddTrophyForm(true);
            };
            const handleDeleteTrophy = (trophyId) => {
              if (editingTrophyId === trophyId) {
                setEditingTrophyId(null);
                setShowAddTrophyForm(false);
              }
              setRaceHistory((prev) => {
                const currentMap = prev?.driverTrophies || {};
                const currentList = currentMap[selectedRankingDriver] || [];
                return {
                  ...prev,
                  driverTrophies: {
                    ...currentMap,
                    [selectedRankingDriver]: currentList.filter((t) => t.id !== trophyId),
                  },
                };
              });
            };
            const handleTrophyPhotoChange = async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              try {
                const compressed = await compressTrophyPhoto(file);
                setTrophyDraft((prev) => ({ ...prev, photoDataUrl: compressed }));
              } catch {
                // ignore invalid image
              }
              e.target.value = '';
            };
            const closeTrophyForm = () => {
              setEditingTrophyId(null);
              setShowAddTrophyForm(false);
              setTrophyDraft({
                eventName: '',
                position: '',
                date: '',
                category: '',
                simulator: 'LMU',
                photoDataUrl: '',
              });
            };
            const closeDriverModal = () => {
              setSelectedRankingDriver(null);
              closeTrophyForm();
              setShowAddSocialForm(false);
              setSocialDraft({ network: 'instagram', url: '', label: '' });
              setShowEditProfileForm(false);
              setDriverModalTab('history');
            };
            const driverProfile = raceHistory?.driverProfiles?.[selectedRankingDriver] || {};
            const driverBdayInfo = getUpcomingBirthdayInfo(driverProfile.birthDate);
            const openEditProfileForm = () => {
              setProfileDraft({
                birthDate: driverProfile.birthDate || '',
                steamId: driverProfile.steamId || '',
                email: driverProfile.email || '',
              });
              setShowEditProfileForm(true);
            };
            const handleSaveProfile = (e) => {
              e.preventDefault();
              setRaceHistory((prev) => ({
                ...prev,
                driverProfiles: {
                  ...(prev?.driverProfiles || {}),
                  [selectedRankingDriver]: {
                    birthDate: profileDraft.birthDate.trim(),
                    steamId: profileDraft.steamId.trim(),
                    email: profileDraft.email.trim(),
                  },
                },
              }));
              setShowEditProfileForm(false);
            };
            const socials = raceHistory?.driverSocials?.[selectedRankingDriver] || [];
            const handleSaveSocial = (e) => {
              e.preventDefault();
              const normalizedUrl = normalizeSocialUrl(socialDraft.network, socialDraft.url);
              if (!normalizedUrl) return;
              const newSocial = {
                id: `soc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                network: socialDraft.network,
                url: normalizedUrl,
                label: socialDraft.label.trim() || socialDraft.url.trim(),
              };
              setRaceHistory((prev) => {
                const currentMap = prev?.driverSocials || {};
                const currentList = currentMap[selectedRankingDriver] || [];
                return {
                  ...prev,
                  driverSocials: {
                    ...currentMap,
                    [selectedRankingDriver]: [...currentList, newSocial],
                  },
                };
              });
              setSocialDraft({ network: 'instagram', url: '', label: '' });
              setShowAddSocialForm(false);
            };
            const handleDeleteSocial = (socialId) => {
              setRaceHistory((prev) => {
                const currentMap = prev?.driverSocials || {};
                const currentList = currentMap[selectedRankingDriver] || [];
                return {
                  ...prev,
                  driverSocials: {
                    ...currentMap,
                    [selectedRankingDriver]: currentList.filter((s) => s.id !== socialId),
                  },
                };
              });
            };
            return (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
                onClick={closeDriverModal}
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="flex h-[min(86vh,680px)] w-full max-w-md flex-col rounded-2xl border border-[#334155] bg-[#0f172a] shadow-2xl overflow-hidden"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-[#334155] bg-[#1e293b] px-4 py-3">
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-bold text-white">
                        {selectedRankingDriver}
                      </h3>
                      <p className="text-[11px] font-mono text-slate-400">
                        Total: {totalStats.laps} voltas • {totalStats.stints}{' '}
                        {totalStats.stints === 1 ? 'stint' : 'stints'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={closeDriverModal}
                      className="rounded-lg border border-[#334155] bg-[#0f172a] p-1 text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex-1 min-h-0 p-4 overflow-y-auto space-y-3">
                    <div className="flex items-center gap-4 rounded-xl border border-[#334155] bg-[#1e293b]/50 p-3">
                      <DriverAvatar90s driver={selectedRankingDriver} size={140} />
                      <div className="flex-1 min-w-0 space-y-2.5">
                        {rankPos && (
                          <div>
                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              Posição no Ranking
                            </div>
                            <div className="mt-0.5 inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1">
                              <Trophy className="h-4 w-4 text-[#eab308]" />
                              <span className="font-mono text-lg font-extrabold text-[#eab308]">
                                #{rankPos}
                              </span>
                            </div>
                          </div>
                        )}

                        <div>
                          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Origem
                          </div>
                          <div className="mt-1 flex items-center gap-2">
                            <span className="text-xl leading-none" title="Brasil">
                              🇧🇷
                            </span>
                            {stateInfo && (
                              <BrazilStateFlagSvg stateCode={stateInfo.code} width={34} height={22} />
                            )}
                          </div>
                          {stateInfo && (
                            <div className="mt-1 text-xs font-semibold text-slate-200">
                              {stateInfo.name} ({stateInfo.code})
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Dados do Piloto (Nascimento, Steam ID, E-mail) */}
                    <div className="rounded-xl border border-[#334155] bg-[#1e293b]/50 p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Dados do Piloto
                          </span>
                          {driverBdayInfo && (
                            <span className="inline-flex items-center rounded-full border border-pink-400/50 bg-pink-500/20 px-1.5 py-0.5 text-[9px] font-extrabold text-pink-200">
                              {driverBdayInfo.isToday
                                ? '🎂 Aniversário Hoje!'
                                : driverBdayInfo.diffDays === 1
                                  ? '🎂 Amanhã!'
                                  : `🎂 Em ${driverBdayInfo.diffDays} dias`}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            showEditProfileForm ? setShowEditProfileForm(false) : openEditProfileForm()
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-[#334155] bg-[#0f172a] px-2 py-1 text-[10px] font-bold text-amber-300 hover:border-[#eab308] cursor-pointer"
                        >
                          <Pencil className="h-3 w-3" />
                          <span>{showEditProfileForm ? 'Fechar' : 'Editar'}</span>
                        </button>
                      </div>

                      {!showEditProfileForm ? (
                        driverProfile.birthDate || driverProfile.steamId || driverProfile.email ? (
                          <div className="grid grid-cols-1 gap-1.5 text-[11px]">
                            {driverProfile.birthDate && (() => {
                              const age = getDriverAge(driverProfile.birthDate);
                              return (
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-slate-400">Nascimento:</span>
                                  <span className="font-mono font-semibold text-slate-100">
                                    {fmtDate(driverProfile.birthDate)}
                                    {age !== null && (
                                      <span className="ml-1.5 text-amber-300">({age} anos)</span>
                                    )}
                                  </span>
                                </div>
                              );
                            })()}
                            {driverProfile.steamId && (
                              <div className="flex items-center justify-between gap-2 min-w-0">
                                <span className="text-slate-400 shrink-0">Steam ID:</span>
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <a
                                    href={getSteamProfileUrl(driverProfile.steamId)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title="Abrir perfil no Steam"
                                    className="truncate font-mono font-semibold text-sky-300 hover:text-sky-200 hover:underline"
                                  >
                                    {driverProfile.steamId}
                                  </a>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      navigator.clipboard?.writeText(driverProfile.steamId);
                                      showToast('Steam ID copiado!', 'success');
                                    }}
                                    title="Copiar Steam ID"
                                    aria-label="Copiar Steam ID"
                                    className="shrink-0 rounded border border-[#334155] bg-[#0f172a] p-1 text-slate-400 hover:border-sky-400/60 hover:text-sky-300 cursor-pointer"
                                  >
                                    <Copy className="h-3 w-3" />
                                  </button>
                                </div>
                              </div>
                            )}
                            {driverProfile.email && (
                              <div className="flex items-center justify-between gap-2 min-w-0">
                                <span className="text-slate-400 shrink-0">E-mail:</span>
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <a
                                    href={`mailto:${driverProfile.email}`}
                                    className="truncate font-mono font-semibold text-amber-300 hover:underline"
                                  >
                                    {driverProfile.email}
                                  </a>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      navigator.clipboard?.writeText(driverProfile.email);
                                      showToast('E-mail copiado!', 'success');
                                    }}
                                    title="Copiar E-mail"
                                    aria-label="Copiar E-mail"
                                    className="shrink-0 rounded border border-[#334155] bg-[#0f172a] p-1 text-slate-400 hover:border-amber-400/60 hover:text-amber-300 cursor-pointer"
                                  >
                                    <Copy className="h-3 w-3" />
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        ) : (
                          <p className="text-[11px] text-slate-500">
                            Nenhum dado pessoal cadastrado (nascimento, Steam ID, e-mail).
                          </p>
                        )
                      ) : (
                        <form
                          onSubmit={handleSaveProfile}
                          className="rounded-lg border border-[#334155] bg-[#0f172a] p-2.5 space-y-2 text-xs"
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">
                                Data de Nascimento
                              </label>
                              <input
                                type="date"
                                value={profileDraft.birthDate}
                                onChange={(e) =>
                                  setProfileDraft((prev) => ({ ...prev, birthDate: e.target.value }))
                                }
                                className="w-full rounded-lg border border-[#334155] bg-[#1e293b] px-2.5 py-1.5 text-xs text-slate-100 focus:border-[#eab308] focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">
                                Steam ID
                              </label>
                              <input
                                type="text"
                                placeholder="Ex: 76561198..."
                                value={profileDraft.steamId}
                                onChange={(e) =>
                                  setProfileDraft((prev) => ({ ...prev, steamId: e.target.value }))
                                }
                                className="w-full rounded-lg border border-[#334155] bg-[#1e293b] px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#eab308] focus:outline-none"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">
                              E-mail
                            </label>
                            <input
                              type="email"
                              placeholder="piloto@email.com"
                              value={profileDraft.email}
                              onChange={(e) =>
                                setProfileDraft((prev) => ({ ...prev, email: e.target.value }))
                              }
                              className="w-full rounded-lg border border-[#334155] bg-[#1e293b] px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#eab308] focus:outline-none"
                            />
                          </div>
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setShowEditProfileForm(false)}
                              className="rounded-lg border border-[#334155] px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:text-white cursor-pointer"
                            >
                              Cancelar
                            </button>
                            <button
                              type="submit"
                              className="rounded-lg bg-[#eab308] px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-950 hover:bg-amber-400 cursor-pointer"
                            >
                              Salvar
                            </button>
                          </div>
                        </form>
                      )}
                    </div>

                    {/* Redes Sociais do Piloto */}
                    <div className="rounded-xl border border-[#334155] bg-[#1e293b]/50 p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Redes Sociais
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowAddSocialForm((prev) => !prev)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#334155] bg-[#0f172a] px-2 py-1 text-[10px] font-bold text-amber-300 hover:border-[#eab308] cursor-pointer"
                        >
                          <Plus className="h-3 w-3" />
                          <span>{showAddSocialForm ? 'Fechar' : 'Adicionar Rede'}</span>
                        </button>
                      </div>

                      {socials.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {socials.map((soc) => {
                            const netLabel =
                              soc.network === 'instagram'
                                ? 'Instagram'
                                : soc.network === 'youtube'
                                  ? 'YouTube'
                                  : 'Facebook';
                            return (
                              <div
                                key={soc.id}
                                className="inline-flex items-center gap-1 rounded-full border border-[#334155] bg-[#0f172a] pl-2 pr-1 py-1 text-[11px] text-slate-200"
                              >
                                <a
                                  href={soc.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title={`Abrir ${netLabel}: ${soc.url}`}
                                  className="inline-flex items-center gap-1.5 hover:text-[#eab308] transition-colors"
                                >
                                  <SocialBrandIcon network={soc.network} className="h-4 w-4 shrink-0" />
                                  <span className="max-w-[130px] truncate font-semibold">
                                    {soc.label || netLabel}
                                  </span>
                                </a>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSocial(soc.id)}
                                  title="Remover rede social"
                                  className="rounded-full p-0.5 text-slate-500 hover:bg-rose-500/20 hover:text-rose-400 cursor-pointer"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        !showAddSocialForm && (
                          <p className="text-[11px] text-slate-500">
                            Nenhuma rede social adicionada.
                          </p>
                        )
                      )}

                      {showAddSocialForm && (
                        <form
                          onSubmit={handleSaveSocial}
                          className="rounded-lg border border-[#334155] bg-[#0f172a] p-2.5 space-y-2 text-xs"
                        >
                          <div className="grid grid-cols-3 gap-1.5">
                            {[
                              { id: 'instagram', label: 'Instagram' },
                              { id: 'youtube', label: 'YouTube' },
                              { id: 'facebook', label: 'Facebook' },
                            ].map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() =>
                                  setSocialDraft((prev) => ({ ...prev, network: opt.id }))
                                }
                                className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-bold transition-colors cursor-pointer ${socialDraft.network === opt.id
                                  ? 'border-[#eab308] bg-amber-500/15 text-white'
                                  : 'border-[#334155] bg-[#1e293b]/70 text-slate-400 hover:text-slate-200'
                                  }`}
                              >
                                <SocialBrandIcon network={opt.id} className="h-3.5 w-3.5 shrink-0" />
                                <span>{opt.label}</span>
                              </button>
                            ))}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              required
                              placeholder={
                                socialDraft.network === 'instagram'
                                  ? '@usuario ou link'
                                  : socialDraft.network === 'youtube'
                                    ? '@canal ou link'
                                    : 'usuario ou link'
                              }
                              value={socialDraft.url}
                              onChange={(e) =>
                                setSocialDraft((prev) => ({ ...prev, url: e.target.value }))
                              }
                              className="w-full rounded-lg border border-[#334155] bg-[#1e293b] px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#eab308] focus:outline-none"
                            />
                            <input
                              type="text"
                              placeholder="Rótulo opcional (ex: Pessoal)"
                              value={socialDraft.label}
                              onChange={(e) =>
                                setSocialDraft((prev) => ({ ...prev, label: e.target.value }))
                              }
                              className="w-full rounded-lg border border-[#334155] bg-[#1e293b] px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#eab308] focus:outline-none"
                            />
                          </div>

                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setShowAddSocialForm(false)}
                              className="rounded-lg border border-[#334155] px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:text-white cursor-pointer"
                            >
                              Cancelar
                            </button>
                            <button
                              type="submit"
                              className="rounded-lg bg-[#eab308] px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-950 hover:bg-amber-400 cursor-pointer"
                            >
                              Salvar
                            </button>
                          </div>
                        </form>
                      )}
                    </div>

                    {/* Sub-abas: Histórico FTR vs Sala de Troféus / Bio */}
                    <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#334155] bg-[#1e293b]/60 p-1">
                      <button
                        type="button"
                        onClick={() => setDriverModalTab('history')}
                        className={`flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition-colors cursor-pointer ${driverModalTab === 'history'
                          ? 'bg-[#eab308] text-slate-950'
                          : 'text-slate-300 hover:bg-slate-800/80'
                          }`}
                      >
                        <Flag className="h-3.5 w-3.5" />
                        <span>Histórico FTR ({entries.length})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDriverModalTab('trophies')}
                        className={`flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition-colors cursor-pointer ${driverModalTab === 'trophies'
                          ? 'bg-[#eab308] text-slate-950'
                          : 'text-slate-300 hover:bg-slate-800/80'
                          }`}
                      >
                        <Award className="h-3.5 w-3.5" />
                        <span>Troféus / Bio ({trophies.length})</span>
                      </button>
                    </div>

                    {driverModalTab === 'history' ? (
                      entries.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-[#334155] bg-[#1e293b]/50 p-5 text-center text-xs text-slate-400">
                          Nenhum registro detalhado por pista e data ainda.
                        </div>
                      ) : (
                        entries.map((ent, idx) => (
                          <div
                            key={`drv-hist-${idx}`}
                            className="flex items-center justify-between gap-3 rounded-xl border border-[#334155] bg-[#1e293b]/80 px-3.5 py-2.5 text-xs"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              {ent.position && (
                                <span
                                  className={`flex h-7 w-8 shrink-0 items-center justify-center rounded-lg font-mono text-[11px] font-extrabold ${getFinishPositionBadgeClass(
                                    ent.position
                                  )}`}
                                >
                                  {formatFinishPositionLabel(ent.position)}
                                </span>
                              )}
                              <div className="min-w-0">
                                <div className="truncate font-bold text-slate-100">{ent.circuit}</div>
                                <div className="font-mono text-[11px] text-slate-400">
                                  {fmtDate(ent.date)}
                                </div>
                              </div>
                            </div>
                            <div className="text-right shrink-0 font-mono">
                              <div className="font-extrabold text-[#eab308]">{ent.laps} voltas</div>
                              <div className="text-[11px] text-slate-400">
                                {ent.stints} {ent.stints === 1 ? 'stint' : 'stints'}
                              </div>
                            </div>
                          </div>
                        ))
                      )
                    ) : (
                      <div className="space-y-2.5">
                        {!showAddTrophyForm ? (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTrophyId(null);
                              setTrophyDraft({
                                eventName: '',
                                position: '',
                                date: '',
                                category: '',
                                simulator: 'LMU',
                                photoDataUrl: '',
                              });
                              setShowAddTrophyForm(true);
                            }}
                            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-amber-500/50 bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-200 hover:bg-amber-500/20 transition-colors cursor-pointer"
                          >
                            <Plus className="h-4 w-4 text-[#eab308]" />
                            <span>Adicionar Campeonato / Etapa / Troféu</span>
                          </button>
                        ) : (
                          <form
                            onSubmit={handleSaveTrophy}
                            className="rounded-xl border border-amber-500/40 bg-[#1e293b] p-3 space-y-2.5 text-xs"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-bold uppercase tracking-wider text-[#eab308] text-[11px]">
                                {editingTrophyId ? 'Editar Troféu / Conquista' : 'Novo Troféu / Conquista'}
                              </span>
                              <button
                                type="button"
                                onClick={closeTrophyForm}
                                className="text-slate-400 hover:text-white cursor-pointer"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </div>

                            <div>
                              <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">
                                Nome do Evento / Etapa / Campeonato *
                              </label>
                              <input
                                type="text"
                                required
                                placeholder="Ex: Etapa 3 Granja Viana / 24h Le Mans Virtual"
                                value={trophyDraft.eventName}
                                onChange={(e) =>
                                  setTrophyDraft((prev) => ({ ...prev, eventName: e.target.value }))
                                }
                                className="w-full rounded-lg border border-[#334155] bg-[#0f172a] px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#eab308] focus:outline-none"
                              />
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">
                                  Posição Final
                                </label>
                                <input
                                  type="text"
                                  placeholder="Ex: 1º / Campeão / P2"
                                  value={trophyDraft.position}
                                  onChange={(e) =>
                                    setTrophyDraft((prev) => ({ ...prev, position: e.target.value }))
                                  }
                                  className="w-full rounded-lg border border-[#334155] bg-[#0f172a] px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#eab308] focus:outline-none"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">
                                  Data do Evento
                                </label>
                                <input
                                  type="date"
                                  value={trophyDraft.date}
                                  onChange={(e) =>
                                    setTrophyDraft((prev) => ({ ...prev, date: e.target.value }))
                                  }
                                  className="w-full rounded-lg border border-[#334155] bg-[#0f172a] px-2.5 py-1.5 text-xs text-slate-100 focus:border-[#eab308] focus:outline-none"
                                />
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">
                                  Categoria
                                </label>
                                <input
                                  type="text"
                                  placeholder="Ex: LMGT3, GT3, Kart 13HP"
                                  value={trophyDraft.category}
                                  onChange={(e) =>
                                    setTrophyDraft((prev) => ({ ...prev, category: e.target.value }))
                                  }
                                  className="w-full rounded-lg border border-[#334155] bg-[#0f172a] px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#eab308] focus:outline-none"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">
                                  Simulador / Modalidade
                                </label>
                                <select
                                  value={trophyDraft.simulator}
                                  onChange={(e) =>
                                    setTrophyDraft((prev) => ({ ...prev, simulator: e.target.value }))
                                  }
                                  className="w-full rounded-lg border border-[#334155] bg-[#0f172a] px-2 py-1.5 text-xs text-slate-100 focus:border-[#eab308] focus:outline-none"
                                >
                                  <option value="LMU">LMU</option>
                                  <option value="AC1">AC1</option>
                                  <option value="ACC">ACC</option>
                                  <option value="ACE">ACE</option>
                                  <option value="RFACTOR 1">RFACTOR 1</option>
                                  <option value="RFACTOR 2">RFACTOR 2</option>
                                  <option value="IRACING">IRACING</option>
                                  <option value="GAME STOCK CAR">GAME STOCK CAR</option>
                                  <option value="AMS1">AMS1</option>
                                  <option value="AMS2">AMS2</option>
                                  <option value="PROJECT CARS 2">PROJECT CARS 2</option>
                                  <option value="GRAN TURISMO">GRAN TURISMO</option>
                                  <option value="KART RENTAL">KART RENTAL</option>
                                </select>
                              </div>
                            </div>

                            <div>
                              <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">
                                Foto do Troféu (opcional)
                              </label>
                              <div className="flex items-center gap-2">
                                <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#334155] bg-[#0f172a] px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-[#eab308] cursor-pointer">
                                  <Camera className="h-3.5 w-3.5 text-[#eab308]" />
                                  <span>{trophyDraft.photoDataUrl ? 'Trocar Foto' : 'Escolher Foto'}</span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    onChange={handleTrophyPhotoChange}
                                    className="hidden"
                                  />
                                </label>
                                {trophyDraft.photoDataUrl && (
                                  <div className="flex items-center gap-2">
                                    <img
                                      src={trophyDraft.photoDataUrl}
                                      alt="Prévia do troféu"
                                      className="h-9 w-9 rounded-lg border border-[#334155] object-cover"
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setTrophyDraft((prev) => ({ ...prev, photoDataUrl: '' }))
                                      }
                                      className="text-[11px] text-rose-400 hover:text-rose-300 cursor-pointer"
                                    >
                                      Remover
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="flex justify-end gap-2 pt-1">
                              <button
                                type="button"
                                onClick={closeTrophyForm}
                                className="rounded-lg border border-[#334155] bg-[#0f172a] px-3 py-1.5 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
                              >
                                Cancelar
                              </button>
                              <button
                                type="submit"
                                className="rounded-lg bg-[#eab308] px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-950 hover:bg-amber-400 cursor-pointer"
                              >
                                {editingTrophyId ? 'Salvar Alterações' : 'Salvar Troféu'}
                              </button>
                            </div>
                          </form>
                        )}

                        {trophies.length === 0 ? (
                          <div className="rounded-xl border border-dashed border-[#334155] bg-[#1e293b]/50 p-5 text-center text-xs text-slate-400">
                            Nenhum campeonato ou troféu registrado na bio ainda.
                          </div>
                        ) : (
                          trophies.map((t) => (
                            <div
                              key={t.id}
                              className="flex items-start gap-3 rounded-xl border border-[#334155] bg-[#1e293b]/80 p-3 text-xs"
                            >
                              {t.photoDataUrl ? (
                                <button
                                  type="button"
                                  onClick={() => setTrophyPhotoPreview({ url: t.photoDataUrl, title: t.eventName })}
                                  className="shrink-0 overflow-hidden rounded-lg border border-amber-500/40 bg-[#0f172a] hover:opacity-90 cursor-pointer"
                                  title="Ampliar foto do troféu"
                                >
                                  <img
                                    src={t.photoDataUrl}
                                    alt={t.eventName}
                                    className="h-14 w-14 object-cover"
                                  />
                                </button>
                              ) : (
                                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-[#334155] bg-[#0f172a] text-[#eab308]">
                                  <Trophy className="h-6 w-6" />
                                </div>
                              )}

                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="font-bold text-slate-100 leading-snug">
                                    {t.eventName}
                                  </div>
                                  <div className="flex shrink-0 items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => handleEditTrophy(t)}
                                      title="Editar troféu"
                                      className="rounded p-1 text-slate-400 hover:bg-amber-500/15 hover:text-[#eab308] cursor-pointer"
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteTrophy(t.id)}
                                      title="Excluir troféu"
                                      className="rounded p-1 text-slate-500 hover:bg-rose-500/15 hover:text-rose-400 cursor-pointer"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5">
                                  {t.position && (
                                    <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-[#eab308]">
                                      🏆 {t.position}
                                    </span>
                                  )}
                                  {t.category && (
                                    <span className="rounded-md border border-[#334155] bg-[#0f172a] px-1.5 py-0.5 text-[10px] font-semibold text-slate-200">
                                      {t.category}
                                    </span>
                                  )}
                                  {t.simulator && (
                                    <span className="rounded-md border border-sky-500/30 bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
                                      {t.simulator}
                                    </span>
                                  )}
                                </div>

                                {t.date && (
                                  <div className="font-mono text-[10px] text-slate-400">
                                    {fmtDate(t.date)}
                                  </div>
                                )}
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* TROPHY PHOTO ZOOM LIGHTBOX */}
          {trophyPhotoPreview && (
            <div
              className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
              onClick={() => setTrophyPhotoPreview(null)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="relative max-w-lg w-full rounded-2xl border border-[#334155] bg-[#0f172a] p-3 shadow-2xl space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-bold text-white">
                    {trophyPhotoPreview.title}
                  </span>
                  <button
                    type="button"
                    onClick={() => setTrophyPhotoPreview(null)}
                    className="rounded-lg border border-[#334155] bg-[#1e293b] p-1 text-slate-300 hover:text-white cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <img
                  src={trophyPhotoPreview.url}
                  alt={trophyPhotoPreview.title}
                  className="max-h-[75vh] w-full rounded-xl object-contain bg-black/40"
                />
              </div>
            </div>
          )}

          {/* ENDURANCE RACE DRIVERS DETAIL MODAL */}
          {selectedEnduranceRace && (() => {
            const fmtDate = (iso) => {
              if (!iso || !iso.includes('-')) return iso || '—';
              const [y, m, d] = iso.split('-');
              return `${d}/${m}/${y}`;
            };
            const drivers = Array.isArray(selectedEnduranceRace.drivers)
              ? selectedEnduranceRace.drivers
              : [];
            return (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
                onClick={() => setSelectedEnduranceRace(null)}
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="flex max-h-[80vh] w-full max-w-md flex-col rounded-2xl border border-[#334155] bg-[#0f172a] shadow-2xl overflow-hidden"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-[#334155] bg-[#1e293b] px-4 py-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`flex h-8 w-9 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-extrabold ${getFinishPositionBadgeClass(
                          selectedEnduranceRace.position
                        )}`}
                      >
                        {formatFinishPositionLabel(selectedEnduranceRace.position)}
                      </span>
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-bold text-white">
                          {selectedEnduranceRace.circuit}
                        </h3>
                        <p className="text-[11px] font-mono text-slate-400">
                          {fmtDate(selectedEnduranceRace.date)}{' '}
                          {selectedEnduranceRace.carLabel ? `• ${selectedEnduranceRace.carLabel}` : ''}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedEnduranceRace(null)}
                      className="rounded-lg border border-[#334155] bg-[#0f172a] p-1 text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="p-4 overflow-y-auto space-y-2">
                    {drivers.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-[#334155] bg-[#1e293b]/50 p-5 text-center text-xs text-slate-400">
                        Nenhum piloto registrado nesta corrida ainda.
                      </div>
                    ) : (
                      drivers.map((d) => (
                        <button
                          type="button"
                          key={`end-drv-${d.driver}`}
                          onClick={() => {
                            setSelectedEnduranceRace(null);
                            setSelectedRankingDriver(d.driver);
                          }}
                          title={`Abrir bio e histórico de ${d.driver}`}
                          className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#334155] bg-[#1e293b]/80 px-3.5 py-2.5 text-left text-xs hover:border-[#eab308]/70 hover:bg-[#1e293b] transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <DriverAvatar90s driver={d.driver} size={30} />
                            <div className="min-w-0">
                              <div className="truncate font-bold text-white hover:text-[#eab308]">
                                {d.driver}
                              </div>
                              <div className="font-mono text-[11px] text-slate-400">
                                {d.stints} {d.stints === 1 ? 'stint' : 'stints'}
                              </div>
                            </div>
                          </div>
                          <div className="font-mono font-extrabold text-[#22c55e] shrink-0">
                            {d.laps} voltas
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* CONFIRMATION MODAL */}
          {confirmDialog && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
              onClick={() => setConfirmDialog(null)}
            >
              <div
                className="w-full max-w-sm rounded-2xl border border-[#334155] bg-[#0f172a] p-5 shadow-2xl space-y-4"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${confirmDialog.tone === 'red'
                      ? 'border-red-500/40 bg-red-500/15 text-red-400'
                      : confirmDialog.tone === 'emerald'
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-[#22c55e]'
                        : 'border-amber-500/40 bg-amber-500/15 text-[#eab308]'
                      }`}
                  >
                    <AlertTriangle className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white">{confirmDialog.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-300">
                      {confirmDialog.message}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setConfirmDialog(null)}
                    className="rounded-lg border border-[#334155] bg-[#1e293b] px-3 py-1.5 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const fn = confirmDialog.onConfirm;
                      setConfirmDialog(null);
                      fn?.();
                    }}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${confirmDialog.tone === 'red'
                      ? 'bg-red-500 text-white hover:bg-red-400'
                      : confirmDialog.tone === 'emerald'
                        ? 'bg-[#22c55e] text-slate-950 hover:bg-emerald-400'
                        : 'bg-[#eab308] text-slate-950 hover:bg-amber-400'
                      }`}
                  >
                    {confirmDialog.confirmLabel}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TOAST NOTIFICATION */}
          {toast && (
            <div className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-xl border border-[#334155] bg-[#0f172a]/95 px-4 py-3 text-xs font-semibold shadow-2xl backdrop-blur-md">
              <span
                className={`h-2 w-2 rounded-full ${toast.type === 'error'
                  ? 'bg-red-400'
                  : toast.type === 'warning'
                    ? 'bg-[#eab308]'
                    : 'bg-[#22c55e]'
                  }`}
              />
              <span className="text-slate-100">{toast.message}</span>
            </div>
          )}
        </div>
      </div>
    </NumericKeypadProvider >
  );
}
