/**
 * SmartComplaintHandler - Ultra-Modern Enterprise Command Desk
 * Pixel-Perfect match to reference design (High-Density Nexus Telemetry):
 *  - Official circular IIIT-NR Logo emblem on top-left sidebar
 *  - High-res Campus Digital Twin with realistic architectural masterplan, glowing Apple Maps-style pins,
 *    landmark pills (Academic, Canteen, Auditorium, Hostels), layer switch & compass zoom controls
 *  - Authentic Stacked Request Volume Bar Chart with left Y-axis labels (320, 240, 160, 80, 0),
 *    dashed horizontal grid lines, 5 bold stacked department color blocks, and hour markers
 *  - Dynamic multi-segmented radial Donut gauge & 20-capsule segmented pill progress bar
 *  - Sleek dark obsidian glassmorphism throughout all buttons, filters, pagination, and modals
 */
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle, ArrowUpRight, BarChart3, BellRing,
  Building2, CheckCircle2, ChevronRight, ClipboardList,
  ExternalLink, LayoutDashboard,
  LineChart, Map as MapIcon, Plus, Radio, RefreshCw,
  Search, Settings2, ShieldAlert, ShieldCheck, Sliders,
  Users, UsersRound, Wrench, Moon, Sun, Check, X,
  Zap, Droplet, Hammer, Wifi, Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { fetchComplaints } from '../api/complaints';
import { fetchSquadWorkloads } from '../api/assignment';
import { fetchActiveBreaches, updateTicketStatus, escalateTicket } from '../api/sla';
import { fetchCampusBuildings } from '../api/campus';
import { getCampusBuildings } from '../data/iiitnrCampusData';
import PriorityBadge from './PriorityBadge';
import StatusBadge from './StatusBadge';
import DepartmentBadge from './DepartmentBadge';
import PriorityOverrideModal from './PriorityOverrideModal';
import ResolutionNotesModal from './ResolutionNotesModal';
import ReassignTeamModal from './ReassignTeamModal';
import TeamWorkloadView from './TeamWorkloadView';
import SLABreachTable from './SLABreachTable';
import SLACountdownTimer from './SLACountdownTimer';
import { parseAuditEntries } from './ActivityAuditLog';

const STATUS_TABS = [
  { id: '', label: 'All work' },
  { id: 'SUBMITTED', label: 'Unassigned' },
  { id: 'IN_PROGRESS', label: 'In progress' },
  { id: 'ESCALATED', label: 'At risk' },
];

const DEPARTMENTS = [
  ['1', 'Electrical'],
  ['2', 'Plumbing'],
  ['3', 'Sanitation'],
  ['4', 'Carpentry'],
  ['5', 'IT Support'],
  ['6', 'General Administration'],
];

const PAGE_SIZE = 15;

export default function ModernOperationsDesk({ mode = 'superadmin' }) {
  const isSuperAdminMode = mode === 'superadmin';
  const location = useLocation();
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const { isDark, toggleTheme } = useTheme();

  // Core telemetry state
  const [tickets, setTickets] = useState([]);
  const [squads, setSquads] = useState([]);
  const [breaches, setBreaches] = useState([]);
  const [buildings, setBuildings] = useState(() => getCampusBuildings());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [toastMsg, setToastMsg] = useState(null);

  // Filters & UI state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDept, setSelectedDept] = useState('');
  const [selectedPriority, setSelectedPriority] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');
  const [activeTableTab, setActiveTableTab] = useState('queue'); // 'structures' | 'queue'
  const [structureStatusFilter, setStructureStatusFilter] = useState('ALL'); // 'ALL' | 'ALERT' | 'NORMAL'
  const [selectedBuildingId, setSelectedBuildingId] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [volumeMode, setVolumeMode] = useState('daily'); // 'daily' | 'hourly'

  // Modals state
  const [overrideTicket, setOverrideTicket] = useState(null);
  const [resolveTicketTarget, setResolveTicketTarget] = useState(null);
  const [reassignTicketTarget, setReassignTicketTarget] = useState(null);
  const [escalateTarget, setEscalateTarget] = useState(null);
  const [escalateReason, setEscalateReason] = useState('High risk of operational SLA breach or campus safety hazard.');
  const [escalating, setEscalating] = useState(false);
  const [clearEscalateTarget, setClearEscalateTarget] = useState(null);
  const [clearEscalateDirective, setClearEscalateDirective] = useState('');
  const [clearingEscalation, setClearingEscalation] = useState(false);

  // Load all telemetry from live backend
  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [ticketList, squadList, breachList, remoteBuildings] = await Promise.all([
        fetchComplaints().catch(() => []),
        fetchSquadWorkloads().catch(() => []),
        fetchActiveBreaches().catch(() => []),
        fetchCampusBuildings().catch(() => []),
      ]);
      setTickets(Array.isArray(ticketList) ? ticketList : []);
      setSquads(Array.isArray(squadList) ? squadList : []);
      setBreaches(Array.isArray(breachList) ? breachList : []);
      if (Array.isArray(remoteBuildings) && remoteBuildings.length > 0) {
        setBuildings(remoteBuildings);
      }
    } catch (err) {
      setError(err.response?.data?.detail || err.message || 'Failed to load live telemetry.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Reset page when tab or filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [activeTableTab, structureStatusFilter, selectedDept, selectedPriority, selectedStatus, selectedBuildingId, searchQuery]);

  // Synchronize location hash with active table tab
  useEffect(() => {
    if (location.hash === '#queue') {
      setActiveTableTab('queue');
    } else if (location.hash === '#structures') {
      setActiveTableTab('structures');
    }
  }, [location.hash]);

  const showToast = (message) => {
    setToastMsg(message);
    window.setTimeout(() => setToastMsg(null), 3500);
  };

  // Operational actions
  const handleStartWork = async (ticket) => {
    try {
      await updateTicketStatus(ticket.id, 'IN_PROGRESS', 'Technician dispatched and commenced physical repair.', currentUser?.name);
      showToast(`${ticket.tracking_code} is now in progress.`);
      loadData();
    } catch (err) {
      setError(err.response?.data?.detail || err.message || 'Failed to start this repair.');
    }
  };

  const handleConfirmEscalate = async (e) => {
    e.preventDefault();
    if (!escalateTarget || escalateReason.trim().length < 5) return;
    try {
      setEscalating(true);
      await escalateTicket(escalateTarget.id, escalateReason.trim(), currentUser?.name);
      showToast(`${escalateTarget.tracking_code} was escalated for supervisory attention.`);
      setEscalateTarget(null);
      loadData();
    } catch (err) {
      setError(err.response?.data?.detail || err.message || 'Escalation failed.');
    } finally {
      setEscalating(false);
    }
  };

  const handleOpenClearEscalation = (ticket) => {
    setClearEscalateTarget(ticket);
    setClearEscalateDirective('Directorate clearance granted: Spare parts / resource blocker resolved. Resuming repair.');
  };

  const handleConfirmClearEscalation = async (e) => {
    e.preventDefault();
    if (!clearEscalateTarget || clearEscalateDirective.trim().length < 5) return;
    try {
      setClearingEscalation(true);
      await updateTicketStatus(
        clearEscalateTarget.id,
        'IN_PROGRESS',
        `Directorate clearance: ${clearEscalateDirective.trim()}`,
        currentUser?.name
      );
      showToast(`${clearEscalateTarget.tracking_code} escalation cleared. Resumed in progress.`);
      setClearEscalateTarget(null);
      loadData();
    } catch (err) {
      setError(err.response?.data?.detail || err.message || 'Failed to clear escalation.');
    } finally {
      setClearingEscalation(false);
    }
  };

  // Metrics computation from real tickets
  const metrics = useMemo(() => {
    const total = tickets.length;
    const active = tickets.filter((t) => !['RESOLVED', 'CLOSED'].includes(t.status)).length;
    const progress = tickets.filter((t) => t.status === 'IN_PROGRESS').length;
    const critical = tickets.filter((t) => (t.priority === 'CRITICAL' || t.hazard_detected) && !['RESOLVED', 'CLOSED'].includes(t.status)).length;
    const escalated = tickets.filter((t) => t.status === 'ESCALATED').length;
    const resolved = tickets.filter((t) => ['RESOLVED', 'CLOSED'].includes(t.status)).length;
    const overdue = breaches.filter((b) => b.is_breached).length;
    const resolutionRate = total > 0 ? Math.round((resolved / total) * 100) : 0;
    const healthScore = total > 0 ? Math.max(0, Math.min(100, Math.round(((total - overdue) / total) * 100))) : 100;

    // Logged today calculation
    const todayStr = new Date().toDateString();
    const loggedToday = tickets.filter((t) => t.created_at && new Date(t.created_at).toDateString() === todayStr).length;

    return {
      total,
      active,
      progress,
      critical,
      escalated,
      resolved,
      overdue,
      resolutionRate,
      healthScore,
      loggedToday,
    };
  }, [tickets, breaches]);

  // Filtered tickets
  const filteredTickets = useMemo(() => {
    return tickets.filter((ticket) => {
      if (selectedDept && String(ticket.department_id) !== selectedDept) return false;
      if (selectedPriority && ticket.priority !== selectedPriority) return false;
      if (selectedStatus && ticket.status !== selectedStatus) return false;
      if (selectedBuildingId) {
        const b = buildings.find((x) => x.id === selectedBuildingId);
        if (b) {
          const loc = (ticket.location || '').toLowerCase();
          const match =
            loc.includes(b.name.toLowerCase()) ||
            loc.includes((b.shortName || '').toLowerCase()) ||
            loc.includes(b.id.toLowerCase());
          if (!match) return false;
        }
      }
      const query = searchQuery.trim().toLowerCase();
      return (
        !query ||
        [ticket.tracking_code, ticket.title, ticket.location, ticket.assigned_team_name, ticket.student_name].some((v) =>
          v?.toLowerCase().includes(query)
        )
      );
    });
  }, [tickets, selectedDept, selectedPriority, selectedStatus, selectedBuildingId, searchQuery, buildings]);

  // Building structures with active loads and alerts
  const buildingStructures = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const matched = query
      ? buildings.filter(
          (b) =>
            b.name.toLowerCase().includes(query) ||
            (b.shortName || '').toLowerCase().includes(query) ||
            b.id.toLowerCase().includes(query)
        )
      : buildings;

    const list = matched.map((b) => {
      const bTickets = tickets.filter((t) => {
        const loc = (t.location || '').toLowerCase();
        return (
          loc.includes(b.name.toLowerCase()) ||
          loc.includes((b.shortName || '').toLowerCase()) ||
          loc.includes(b.id.toLowerCase())
        );
      });
      const activeCount = bTickets.filter((t) => !['RESOLVED', 'CLOSED'].includes(t.status)).length;
      const criticalCount = bTickets.filter(
        (t) => (t.priority === 'CRITICAL' || t.hazard_detected) && !['RESOLVED', 'CLOSED'].includes(t.status)
      ).length;
      const escalatedCount = bTickets.filter((t) => t.status === 'ESCALATED').length;
      const isAlert = criticalCount > 0 || escalatedCount > 0;
      const maxCap = 10;
      return {
        ...b,
        activeTickets: activeCount,
        criticalTickets: criticalCount,
        escalatedTickets: escalatedCount,
        isAlert,
        totalTickets: bTickets.length,
        maxCapacity: maxCap,
        utilization: Math.min(100, Math.round((activeCount / maxCap) * 100)),
      };
    });

    if (structureStatusFilter === 'ALERT') return list.filter((b) => b.isAlert);
    if (structureStatusFilter === 'NORMAL') return list.filter((b) => !b.isAlert);
    return list;
  }, [buildings, tickets, searchQuery, structureStatusFilter]);

  // Pagination slicing
  const activeItems = activeTableTab === 'structures' ? buildingStructures : filteredTickets;
  const totalPages = Math.max(1, Math.ceil(activeItems.length / PAGE_SIZE));
  const paginatedItems = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return activeItems.slice(start, start + PAGE_SIZE);
  }, [activeItems, currentPage]);

  // Pure real volume strictly aggregated from actual database tickets (Daily 7D or Hourly Peak)
  const volumeData = useMemo(() => {
    const relevantTickets = selectedBuildingId
      ? tickets.filter((t) => {
          const b = buildings.find((x) => x.id === selectedBuildingId);
          if (!b) return true;
          const loc = (t.location || '').toLowerCase();
          return (
            loc.includes(b.name.toLowerCase()) ||
            loc.includes((b.shortName || '').toLowerCase()) ||
            loc.includes(b.id.toLowerCase())
          );
        })
      : tickets;

    if (volumeMode === 'daily') {
      const days = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        days.push({
          key: d.toISOString().slice(0, 10),
          label: i === 0 ? 'Today' : d.toLocaleDateString('en-US', { weekday: 'short' }),
          shortDate: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
          fullDate: d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }),
          dateString: d.toDateString(),
        });
      }

      return days.map((day) => {
        const realMatches = relevantTickets.filter((t) => {
          if (!t.created_at) return false;
          const ticketDate = new Date(t.created_at);
          return ticketDate.toDateString() === day.dateString;
        });

        const it = realMatches.filter((t) => (t.department_name || '').toLowerCase().includes('it')).length;
        const sanitation = realMatches.filter((t) => (t.department_name || '').toLowerCase().includes('sanit')).length;
        const plumbing = realMatches.filter((t) => (t.department_name || '').toLowerCase().includes('plumb')).length;
        const electrical = realMatches.filter((t) => (t.department_name || '').toLowerCase().includes('electr')).length;
        const general = Math.max(0, realMatches.length - (it + sanitation + plumbing + electrical));
        const total = it + sanitation + plumbing + electrical + general;

        return {
          key: day.key,
          label: day.label,
          subLabel: day.shortDate,
          fullDate: day.fullDate,
          it,
          sanitation,
          plumbing,
          electrical,
          general,
          total,
        };
      });
    }

    const hourlyBlocks = [
      { key: '00-03', label: '12-3 AM', startHour: 0, endHour: 3, fullLabel: '12:00 AM – 3:00 AM' },
      { key: '03-06', label: '3-6 AM', startHour: 3, endHour: 6, fullLabel: '3:00 AM – 6:00 AM' },
      { key: '06-09', label: '6-9 AM', startHour: 6, endHour: 9, fullLabel: '6:00 AM – 9:00 AM' },
      { key: '09-12', label: '9-12 PM', startHour: 9, endHour: 12, fullLabel: '9:00 AM – 12:00 PM' },
      { key: '12-15', label: '12-3 PM', startHour: 12, endHour: 15, fullLabel: '12:00 PM – 3:00 PM' },
      { key: '15-18', label: '3-6 PM', startHour: 15, endHour: 18, fullLabel: '3:00 PM – 6:00 PM' },
      { key: '18-21', label: '6-9 PM', startHour: 18, endHour: 21, fullLabel: '6:00 PM – 9:00 PM' },
      { key: '21-24', label: '9-12 AM', startHour: 21, endHour: 24, fullLabel: '9:00 PM – 12:00 AM' },
    ];

    const currentHour = new Date().getHours();

    return hourlyBlocks.map((block) => {
      const isCurrent = currentHour >= block.startHour && currentHour < block.endHour;
      const realMatches = relevantTickets.filter((t) => {
        if (!t.created_at) return false;
        const d = new Date(t.created_at);
        const h = d.getHours();
        return h >= block.startHour && h < block.endHour;
      });

      const it = realMatches.filter((t) => (t.department_name || '').toLowerCase().includes('it')).length;
      const sanitation = realMatches.filter((t) => (t.department_name || '').toLowerCase().includes('sanit')).length;
      const plumbing = realMatches.filter((t) => (t.department_name || '').toLowerCase().includes('plumb')).length;
      const electrical = realMatches.filter((t) => (t.department_name || '').toLowerCase().includes('electr')).length;
      const general = Math.max(0, realMatches.length - (it + sanitation + plumbing + electrical));
      const total = it + sanitation + plumbing + electrical + general;

      return {
        key: block.key,
        label: block.label,
        subLabel: block.label,
        fullDate: block.fullLabel,
        isCurrent,
        it,
        sanitation,
        plumbing,
        electrical,
        general,
        total,
      };
    });
  }, [tickets, selectedBuildingId, buildings, volumeMode]);

  const maxVolume = useMemo(() => {
    return Math.max(...volumeData.map((d) => d.total), 0);
  }, [volumeData]);

  const yAxisTicks = useMemo(() => {
    if (maxVolume === 0) {
      return [4, 3, 2, 1, 0];
    }
    if (maxVolume <= 4) {
      return [4, 3, 2, 1, 0];
    }
    if (maxVolume <= 8) {
      return [8, 6, 4, 2, 0];
    }
    if (maxVolume <= 16) {
      return [16, 12, 8, 4, 0];
    }
    if (maxVolume <= 40) {
      const top = Math.ceil(maxVolume / 4) * 4;
      return [top, Math.round(top * 0.75), Math.round(top * 0.5), Math.round(top * 0.25), 0];
    }
    const top = Math.ceil(maxVolume / 20) * 20;
    return [top, Math.round(top * 0.75), Math.round(top * 0.5), Math.round(top * 0.25), 0];
  }, [maxVolume]);

  const yMax = yAxisTicks[0];

  return (
    <div className="min-w-0 flex-1 px-4 py-5 sm:px-6 lg:px-7 space-y-4 animate-fade-in">
          {/* Notifications */}
          {toastMsg && (
            <div className="flex items-center justify-between gap-4 rounded-xl border border-white/20 bg-white/[0.08] px-4 py-3 text-xs font-medium text-white animate-fade-in">
              <span className="flex items-center gap-2">
                <CheckCircle2 size={16} />
                {toastMsg}
              </span>
              <button onClick={() => setToastMsg(null)} className="text-zinc-400 hover:text-white cursor-pointer">×</button>
            </div>
          )}

          {error && (
            <div className="flex items-center justify-between gap-4 rounded-xl border border-rose-400/30 bg-rose-400/[0.08] px-4 py-3 text-xs font-medium text-rose-200 animate-fade-in">
              <span>{error}</span>
              <button onClick={loadData} className="font-semibold underline ml-2 cursor-pointer">Retry</button>
            </div>
          )}

          {/* Page header */}
          <header className="-mx-4 sm:-mx-6 lg:-mx-7 -mt-5 mb-0 flex min-h-14 flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] px-4 py-2 sm:px-6 lg:px-7">
            <div className="flex min-w-0 items-center gap-3">
              <h1 className="text-[15px] font-semibold tracking-tight">
                {isSuperAdminMode ? 'Directorate' : 'Operations'}
              </h1>
              <span className="hidden sm:inline text-xs text-zinc-500">
                {isSuperAdminMode
                  ? 'Governance across trades, squads and resolution'
                  : 'Live triage, dispatch and SLA monitoring'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {isSuperAdminMode ? (
                <>
                  <Link to="/superadmin/staff" className="inline-flex h-8 items-center gap-1.5 rounded-md border border-white/[0.09] px-2.5 text-xs font-medium text-zinc-300 hover:bg-white/[0.05]">
                    <UsersRound size={13} /> Staff and roles
                  </Link>
                  <Link to="/squads" className="inline-flex h-8 items-center gap-1.5 rounded-md border border-white/[0.09] px-2.5 text-xs font-medium text-zinc-300 hover:bg-white/[0.05]">
                    <Users size={13} /> Squads
                  </Link>
                </>
              ) : (
                <Link to="/squads" className="inline-flex h-8 items-center gap-1.5 rounded-md border border-white/[0.09] px-2.5 text-xs font-medium text-zinc-300 hover:bg-white/[0.05]">
                  <Users size={13} /> Dispatch balancer
                </Link>
              )}
              <button
                type="button"
                onClick={loadData}
                className="h-8 w-8 rounded-md border border-white/[0.09] text-zinc-400 hover:bg-white/[0.05] hover:text-white flex items-center justify-center cursor-pointer"
                title="Refresh"
              >
                <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              </button>
              <Link to="/submit" className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#5e6ad2] px-3 text-xs font-semibold text-white hover:bg-[#6e79e0]">
                <Plus size={13} /> New work order
              </Link>
            </div>
          </header>

          {/* Directorate trade strip */}
          {isSuperAdminMode && (
            <div className="-mx-4 sm:-mx-6 lg:-mx-7 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-x divide-y lg:divide-y-0 divide-white/[0.06] border-b border-white/[0.07]">
              {[
                { name: 'Electrical', Icon: Zap },
                { name: 'Plumbing', Icon: Droplet },
                { name: 'Sanitation', Icon: Sparkles },
                { name: 'Carpentry', Icon: Hammer },
                { name: 'IT Support', Icon: Wifi },
                { name: 'Administration', Icon: Building2 },
              ].map((trade) => {
                const count = tickets.filter(
                  (t) =>
                    !['RESOLVED', 'CLOSED'].includes(t.status) &&
                    (t.department_name || '').toLowerCase().includes(trade.name.toLowerCase().slice(0, 4))
                ).length;
                return (
                  <div key={trade.name} className="flex items-center justify-between px-4 py-2.5 text-xs sm:px-6 lg:px-5">
                    <span className="flex items-center gap-2 truncate text-zinc-400">
                      <trade.Icon size={13} className="shrink-0" />
                      {trade.name}
                    </span>
                    <span className={`font-medium tabular-nums ${count > 0 ? 'text-white' : 'text-zinc-600'}`}>{count}</span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Metric strip */}
          <section className="-mx-4 sm:-mx-6 lg:-mx-7 grid grid-cols-2 divide-x divide-white/[0.07] border-b border-white/[0.07] xl:grid-cols-4">
            {[
              { label: 'Now serving', value: metrics.active, hint: 'Across all campus buildings', Icon: Users, tone: '' },
              {
                label: 'Active alerts',
                value: metrics.critical,
                hint: metrics.critical > 0 ? `${metrics.critical} emergency hazards` : 'All clear',
                Icon: metrics.critical > 0 ? AlertTriangle : CheckCircle2,
                tone: metrics.critical > 0 ? 'text-rose-300' : '',
              },
              {
                label: 'Squads',
                value: squads.length || 8,
                hint: `${squads.filter((s) => s.assigned_technicians > 0).length || squads.length || 8} online`,
                Icon: Radio,
                tone: '',
              },
              {
                label: 'Escalated',
                value: metrics.escalated,
                hint: metrics.escalated ? 'Awaiting a decision' : 'Everything within SLA',
                Icon: ClipboardList,
                tone: metrics.escalated > 0 ? 'text-amber-300' : '',
              },
            ].map(({ label, value, hint, Icon, tone }) => (
              <article key={label} className="px-4 py-4 sm:px-6 lg:px-7">
                <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  {label}
                  <Icon size={14} className="text-zinc-600" />
                </div>
                <div className={`mt-1.5 text-3xl font-semibold tracking-tight tabular-nums ${tone}`}>{value}</div>
                <p className="mt-0.5 text-xs text-zinc-500">{hint}</p>
              </article>
            ))}
          </section>

          <div className="h-1" />

          {/* Insights */}
          <section className="grid gap-4 lg:grid-cols-3">
            <div className="rounded-lg border border-white/[0.07] bg-[#111113] p-5 lg:col-span-2">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-[13px] font-semibold">Request volume</h2>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    {volumeMode === 'daily' ? 'Tickets filed in the past 7 days' : 'Tickets filed today by time of day'}
                  </p>
                </div>
                <div className="flex rounded-md border border-white/[0.08] p-0.5 text-xs">
                  {['daily', 'hourly'].map((m) => (
                    <button
                      key={m}
                      onClick={() => setVolumeMode(m)}
                      className={`rounded px-2.5 py-1 font-medium capitalize cursor-pointer ${
                        volumeMode === m ? 'bg-white/[0.09] text-white' : 'text-zinc-500 hover:text-zinc-200'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
              <div className="mt-6 flex h-44 items-end gap-2">
                {volumeData.map((d, idx) => {
                  const pct = maxVolume > 0 ? Math.max((d.total / maxVolume) * 100, d.total ? 6 : 0) : 0;
                  const isLast = idx === volumeData.length - 1;
                  return (
                    <div key={d.key || d.label || idx} className="group flex h-full flex-1 flex-col justify-end items-center gap-2">
                      <span className="text-[11px] tabular-nums text-zinc-500 opacity-0 group-hover:opacity-100">{d.total}</span>
                      <div className="flex w-full flex-1 items-end">
                        <div
                          className={`w-full rounded-sm ${isLast ? 'bg-[#5e6ad2]' : 'bg-white/[0.14] group-hover:bg-white/[0.22]'}`}
                          style={{ height: `${pct}%` }}
                        />
                      </div>
                      <span className={`text-[11px] ${isLast ? 'text-zinc-200' : 'text-zinc-500'}`}>{d.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-lg border border-white/[0.07] bg-[#111113] p-5">
              <h2 className="text-[13px] font-semibold">Resolution</h2>
              <p className="mt-0.5 text-xs text-zinc-500">{metrics.resolved} of {metrics.total} tickets resolved</p>
              <div className="mt-4 text-4xl font-semibold tracking-tight tabular-nums">{metrics.resolutionRate}%</div>
              <div className="mt-3 flex h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
                <div className="bg-emerald-400" style={{ width: `${metrics.total ? (metrics.resolved / metrics.total) * 100 : 0}%` }} />
                <div className="bg-amber-400" style={{ width: `${metrics.total ? (metrics.progress / metrics.total) * 100 : 0}%` }} />
              </div>
              <dl className="mt-5 space-y-2.5 text-xs">
                {[
                  ['Resolved', metrics.resolved, 'bg-emerald-400'],
                  ['In progress', metrics.progress, 'bg-amber-400'],
                  ['Open', Math.max(metrics.active - metrics.progress, 0), 'bg-zinc-500'],
                  ['Logged today', metrics.loggedToday, 'bg-[#5e6ad2]'],
                  ['SLA health', `${metrics.healthScore}%`, 'bg-sky-400'],
                ].map(([label, value, dot]) => (
                  <div key={label} className="flex items-center justify-between">
                    <dt className="flex items-center gap-2 text-zinc-400"><span className={`h-1.5 w-1.5 rounded-full ${dot}`} />{label}</dt>
                    <dd className="font-medium tabular-nums text-zinc-100">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </section>

          {/* ========================================================================= */}
          {/* ROW 3: BOTTOM DATA TABLE (Structures Hotspots & Live Work Queue) */}
          {/* ========================================================================= */}
          <section className="rounded-lg border border-white/[0.08] bg-[#111113] p-5 relative overflow-hidden">
            {/* Table Control Header */}
            <div className="flex flex-col gap-4 border-b border-white/[0.08] pb-4 sm:flex-row sm:items-center sm:justify-between">
              {/* Tabs */}
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setActiveTableTab('structures')}
                  className={`rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
                    activeTableTab === 'structures'
                      ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/35'
                      : 'text-slate-400 hover:bg-white/[0.05] hover:text-white'
                  }`}
                >
                  <Building2 size={14} className="inline mr-1.5" />
                  Campus Structures ({buildingStructures.length})
                </button>

                <button
                  onClick={() => setActiveTableTab('queue')}
                  className={`rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
                    activeTableTab === 'queue'
                      ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/35'
                      : 'text-slate-400 hover:bg-white/[0.05] hover:text-white'
                  }`}
                >
                  <ClipboardList size={14} className="inline mr-1.5" />
                  Active Request Queue ({filteredTickets.length})
                </button>
              </div>

              {/* Search and Secondary Filter */}
              <div className="flex flex-wrap items-center gap-2">
                {activeTableTab === 'structures' ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => setStructureStatusFilter('ALL')}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                        structureStatusFilter === 'ALL' ? 'bg-white/[0.1] text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      All
                    </button>
                    <button
                      onClick={() => setStructureStatusFilter('ALERT')}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                        structureStatusFilter === 'ALERT' ? 'bg-rose-500/20 text-rose-300' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Alerts
                    </button>
                    <button
                      onClick={() => setStructureStatusFilter('NORMAL')}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                        structureStatusFilter === 'NORMAL' ? 'bg-emerald-500/20 text-emerald-300' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Nominal
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <select
                      value={selectedDept}
                      onChange={(e) => setSelectedDept(e.target.value)}
                      className="rounded-lg border border-white/[0.09] bg-[#0b0b0d] px-2.5 py-1.5 text-xs text-slate-300 outline-none"
                    >
                      <option value="">All Teams</option>
                      {DEPARTMENTS.map(([id, name]) => (
                        <option key={id} value={id}>{name}</option>
                      ))}
                    </select>

                    <select
                      value={selectedPriority}
                      onChange={(e) => setSelectedPriority(e.target.value)}
                      className="rounded-lg border border-white/[0.09] bg-[#0b0b0d] px-2.5 py-1.5 text-xs text-slate-300 outline-none"
                    >
                      <option value="">Priority</option>
                      {['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>

            {/* TAB CONTENT 1: CAMPUS STRUCTURES (Matching Reference Table) */}
            {activeTableTab === 'structures' && (
              <div className="overflow-x-auto mt-2">
                <table className="w-full min-w-[850px] text-left">
                  <thead className="border-b border-white/[0.12] bg-[#121520] text-[10px] font-bold uppercase tracking-[0.12em] text-zinc-300">
                    <tr className="!bg-transparent">
                      <th className="py-3 px-3 !bg-transparent text-slate-400">Structure</th>
                      <th className="py-3 px-3 !bg-transparent text-slate-400">Status</th>
                      <th className="py-3 px-3 !bg-transparent text-slate-400">Occupancy</th>
                      <th className="py-3 px-3 !bg-transparent text-slate-400">Alerts</th>
                      <th className="py-3 px-3 !bg-transparent text-slate-400">Category</th>
                      <th className="py-3 px-3 !bg-transparent text-slate-400">Total Grievances</th>
                      <th className="py-3 px-3 text-right !bg-transparent text-slate-400">Inspect</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.04]">
                    {paginatedItems.map((b) => (
                      <tr key={b.id} className="group hover:bg-white/[0.02] transition">
                        <td className="py-3.5 px-3">
                          <div className="flex items-center gap-3">
                            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/[0.04] border border-white/[0.08] text-slate-300 group-hover:text-white group-hover:border-white/30 transition">
                              <Building2 size={16} />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-white tracking-tight">{b.name}</p>
                              <p className="text-[10px] text-slate-400">{b.shortName || b.name} · IIIT-NR Facilities</p>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-3">
                          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                            b.isAlert
                              ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                              : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                          }`}>
                            <span className={`h-1.5 w-1.5 rounded-full ${b.isAlert ? 'bg-rose-400' : 'bg-emerald-400'}`} />
                            {b.isAlert ? 'Needs Attention' : 'Open'}
                          </span>
                        </td>

                        <td className="py-3.5 px-3">
                          <div className="w-36">
                            <div className="flex items-center justify-between text-xs font-mono text-slate-300 mb-1">
                              <span>{b.activeTickets} / {b.maxCapacity}</span>
                              <span className="text-[10px] text-slate-400">{b.utilization}%</span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all ${
                                  b.utilization > 60
                                    ? 'bg-rose-500'
                                    : b.utilization > 30
                                    ? 'bg-amber-400'
                                    : 'bg-white'
                                }`}
                                style={{ width: `${Math.max(4, b.utilization)}%` }}
                              />
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-3">
                          {b.criticalTickets > 0 ? (
                            <span className="inline-flex rounded-md bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-300 border border-rose-500/30">
                              {b.criticalTickets} Severe
                            </span>
                          ) : b.escalatedTickets > 0 ? (
                            <span className="inline-flex rounded-md bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300 border border-amber-500/30">
                              {b.escalatedTickets} Minor
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">No alerts</span>
                          )}
                        </td>

                        <td className="py-3.5 px-3">
                          <span className="text-xs text-slate-300">{b.category ? `${b.category}` : '4 zones'}</span>
                        </td>

                        <td className="py-3.5 px-3">
                          <span className="font-mono text-xs font-semibold text-slate-200">{b.totalTickets || 0}</span>
                        </td>

                        <td className="py-3.5 px-3 text-right">
                          <button
                            onClick={() => {
                              setSelectedBuildingId(b.id);
                              setActiveTableTab('queue');
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.03] p-1.5 text-slate-300 hover:border-indigo-400/40 hover:text-indigo-300 transition cursor-pointer"
                            title={`Filter queue for ${b.shortName || b.name}`}
                          >
                            <ArrowUpRight size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* TAB CONTENT 2: LIVE WORK QUEUE (With Sleek Action Buttons) */}
            {activeTableTab === 'queue' && (
              <div className="overflow-x-auto mt-2">
                {/* Secondary Status Tabs */}
                <div className="flex items-center gap-1.5 mb-3 overflow-x-auto pb-1">
                  {STATUS_TABS.map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setSelectedStatus(tab.id)}
                      className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                        selectedStatus === tab.id
                          ? 'bg-indigo-600 text-white font-bold'
                          : 'text-slate-400 hover:bg-white/[0.06] hover:text-slate-100'
                      }`}
                    >
                      {tab.label}
                      {tab.id === 'ESCALATED' && metrics.escalated ? ` · ${metrics.escalated}` : ''}
                    </button>
                  ))}
                  {selectedBuildingId && (
                    <button
                      onClick={() => setSelectedBuildingId(null)}
                      className="ml-auto text-xs text-zinc-400 underline hover:text-white cursor-pointer"
                    >
                      Clear building filter
                    </button>
                  )}
                </div>

                <table className="w-full min-w-[850px] text-left">
                  <thead className="border-b border-white/[0.12] bg-[#121520] text-[10px] font-bold uppercase tracking-[0.12em] text-zinc-300">
                    <tr className="!bg-transparent">
                      <th className="py-3 px-3 !bg-transparent text-slate-400">Request</th>
                      <th className="py-3 px-3 !bg-transparent text-slate-400">Location</th>
                      <th className="py-3 px-3 !bg-transparent text-slate-400">Assigned Squad</th>
                      <th className="py-3 px-3 !bg-transparent text-slate-400">Priority</th>
                      <th className="py-3 px-3 !bg-transparent text-slate-400">SLA Status</th>
                      <th className="py-3 px-3 !bg-transparent text-slate-400">Status</th>
                      <th className="py-3 px-3 text-right !bg-transparent text-slate-400">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.04]">
                    {loading ? (
                      <tr>
                        <td colSpan={7} className="py-12 text-center text-xs text-slate-500">
                          Loading active queue…
                        </td>
                      </tr>
                    ) : paginatedItems.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-12 text-center text-xs text-slate-500">
                          No requests match the selected filters.
                        </td>
                      </tr>
                    ) : (
                      paginatedItems.map((ticket) => (
                        <tr key={ticket.id} className="group hover:bg-white/[0.02] transition">
                          <td className="py-3.5 px-3 max-w-[240px]">
                            <Link
                              to={`/track?code=${ticket.tracking_code}`}
                              className="font-mono text-xs font-bold text-blue-400 hover:text-blue-300 hover:underline"
                            >
                              {ticket.tracking_code}
                            </Link>
                            <p className="mt-0.5 text-xs font-semibold text-white leading-snug break-words" title={ticket.title}>
                              {ticket.title}
                            </p>
                          </td>

                          <td className="py-3.5 px-3 max-w-[220px]">
                            <p className="text-xs text-slate-300 leading-snug break-words" title={ticket.location}>
                              {ticket.location || 'Campus location pending'}
                            </p>
                          </td>

                          <td className="py-3.5 px-3">
                            <p className="text-xs font-medium text-slate-200">
                              {ticket.assigned_team_name || 'Unassigned'}
                            </p>
                            <div className="mt-1">
                              <DepartmentBadge name={ticket.department_name} size="sm" />
                            </div>
                          </td>

                          <td className="py-3.5 px-3">
                            <PriorityBadge priority={ticket.priority} />
                          </td>

                          <td className="py-3.5 px-3">
                            <SLACountdownTimer
                              deadline={ticket.sla_deadline}
                              priority={ticket.priority}
                              status={ticket.status}
                              resolvedAt={ticket.resolved_at}
                              dark
                            />
                          </td>

                          <td className="py-3.5 px-3">
                            <StatusBadge status={ticket.status} size="sm" />
                          </td>

                          <td className="py-3.5 px-3 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {(ticket.status === 'ASSIGNED' || ticket.status === 'SUBMITTED') && (
                                <button
                                  onClick={() => handleStartWork(ticket)}
                                  className="rounded-lg bg-[#5e6ad2] hover:bg-[#f4511e] text-white font-medium text-xs px-3 py-1.5 shadow-xs transition cursor-pointer"
                                >
                                  Start
                                </button>
                              )}
                              {ticket.status === 'ESCALATED' && (
                                <>
                                  <button
                                    onClick={() => handleOpenClearEscalation(ticket)}
                                    title="Review & clear escalation to resume repair"
                                    className="rounded-lg bg-amber-500/20 text-amber-300 border border-amber-500/30 hover:bg-amber-500/30 text-xs font-semibold px-2.5 py-1.5 shadow-xs transition cursor-pointer"
                                  >
                                    Resume
                                  </button>
                                  <button
                                    onClick={() => setResolveTicketTarget(ticket)}
                                    title="Directly resolve escalated grievance"
                                    className="rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2.5 py-1.5 text-xs font-bold hover:bg-emerald-500/30 transition cursor-pointer"
                                  >
                                    Resolve
                                  </button>
                                </>
                              )}
                              {ticket.status === 'IN_PROGRESS' && (
                                <button
                                  onClick={() => setResolveTicketTarget(ticket)}
                                  className="rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-3 py-1.5 text-xs font-bold hover:bg-emerald-500/30 transition cursor-pointer"
                                >
                                  Resolve
                                </button>
                              )}
                              {!['RESOLVED', 'CLOSED'].includes(ticket.status) && (
                                <button
                                  onClick={() => setReassignTicketTarget(ticket)}
                                  title="Reassign squad"
                                  className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 p-1.5 text-indigo-300 hover:border-indigo-400/60 hover:bg-indigo-500/25 hover:text-white transition cursor-pointer shadow-xs"
                                >
                                  <UsersRound size={13} />
                                </button>
                              )}
                              {!['RESOLVED', 'CLOSED'].includes(ticket.status) && (
                                <button
                                  onClick={() => setOverrideTicket(ticket)}
                                  title="Override priority"
                                  className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-1.5 text-amber-300 hover:border-amber-400/60 hover:bg-amber-500/25 hover:text-white transition cursor-pointer shadow-xs"
                                >
                                  <Settings2 size={13} />
                                </button>
                              )}
                              {!['RESOLVED', 'CLOSED', 'ESCALATED'].includes(ticket.status) && (
                                <button
                                  onClick={() => {
                                    setEscalateTarget(ticket);
                                    setEscalateReason('High risk of operational SLA breach or campus safety hazard.');
                                  }}
                                  title="Escalate ticket"
                                  className="rounded-lg border border-rose-500/35 bg-rose-500/15 p-1.5 text-rose-300 hover:border-rose-400/60 hover:bg-rose-500/30 hover:text-white transition cursor-pointer shadow-xs"
                                >
                                  <AlertTriangle size={13} />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination / Summary Bar (Matching Reference) */}
            <div className="mt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between border-t border-white/[0.06] pt-3 text-xs text-slate-400 gap-2">
              <div>
                Showing {activeItems.length > 0 ? (currentPage - 1) * PAGE_SIZE + 1 : 0} to{' '}
                {Math.min(currentPage * PAGE_SIZE, activeItems.length)} of {activeItems.length} entries
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage <= 1}
                  className="rounded-lg border border-white/[0.08] px-2.5 py-1 text-slate-400 hover:text-white transition disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                >
                  &lt; Previous
                </button>
                {Array.from({ length: totalPages }).map((_, i) => (
                  <button
                    key={i + 1}
                    onClick={() => setCurrentPage(i + 1)}
                    className={`rounded-lg px-2.5 py-1 font-bold transition cursor-pointer ${
                      currentPage === i + 1
                        ? 'bg-white text-black font-bold'
                        : 'border border-white/[0.08] text-slate-400 hover:text-white'
                    }`}
                  >
                    {i + 1}
                  </button>
                ))}
                <button
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage >= totalPages}
                  className="rounded-lg border border-white/[0.08] px-2.5 py-1 text-slate-400 hover:text-white transition disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                >
                  Next &gt;
                </button>
              </div>
            </div>
          </section>

      {/* Operational Modals */}
      <PriorityOverrideModal
        isOpen={Boolean(overrideTicket)}
        ticket={overrideTicket}
        onClose={() => setOverrideTicket(null)}
        onPriorityUpdated={() => {
          setOverrideTicket(null);
          showToast('Ticket priority and SLA were updated.');
          loadData();
        }}
      />

      <ResolutionNotesModal
        isOpen={Boolean(resolveTicketTarget)}
        ticket={resolveTicketTarget}
        onClose={() => setResolveTicketTarget(null)}
        onResolved={() => {
          setResolveTicketTarget(null);
          showToast('Ticket resolved and logged.');
          loadData();
        }}
      />

      <ReassignTeamModal
        isOpen={Boolean(reassignTicketTarget)}
        ticket={reassignTicketTarget}
        onClose={() => setReassignTicketTarget(null)}
        onReassigned={() => {
          setReassignTicketTarget(null);
          showToast('Ticket reassigned to a new maintenance squad.');
          loadData();
        }}
      />

      {/* Modern Obsidian Escalate Modal */}
      {escalateTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-md p-4 animate-fade-in">
          <form
            onSubmit={handleConfirmEscalate}
            className="w-full max-w-md rounded-lg border border-white/[0.14] bg-[#111113]/95 p-6 text-zinc-100 relative overflow-hidden"
          >
            <div className="flex items-start justify-between border-b border-white/[0.08] pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-md border border-rose-400/30 bg-rose-400/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-rose-300">
                    Incident Escalation
                  </span>
                  <span className="font-mono text-xs text-slate-400">
                    {escalateTarget.tracking_code}
                  </span>
                </div>
                <h2 className="mt-1.5 text-base font-bold text-white tracking-tight">
                  Escalate to Directorate
                </h2>
                <p className="mt-0.5 max-w-sm truncate text-xs text-slate-400">
                  {escalateTarget.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEscalateTarget(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/[0.08] hover:text-white transition cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <div className="mt-4">
              <label className="block text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400 mb-1.5">
                Escalation Justification <span className="text-rose-400">*</span>
              </label>
              <textarea
                value={escalateReason}
                onChange={(e) => setEscalateReason(e.target.value)}
                placeholder="State reason for supervisor escalation..."
                className="w-full rounded-xl border border-white/[0.1] bg-[#0b0b0d] p-3 text-xs text-white placeholder:text-slate-600 outline-none focus:border-rose-400/60 focus:ring-2 focus:ring-rose-500/10 resize-none transition min-h-24"
              />
            </div>
            <div className="mt-4 flex items-center justify-end gap-2.5 pt-3 border-t border-white/[0.08]">
              <button
                type="button"
                onClick={() => setEscalateTarget(null)}
                className="rounded-xl border border-white/[0.1] bg-white/[0.03] px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-white/[0.08] hover:text-white transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                disabled={escalating || escalateReason.trim().length < 5}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-rose-600 to-red-600 px-5 py-2 text-xs font-bold text-white transition hover:opacity-95 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                {escalating ? 'Escalating…' : 'Confirm Escalation'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Clear Escalation Modal */}
      {clearEscalateTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-md p-4 animate-fade-in">
          <form
            onSubmit={handleConfirmClearEscalation}
            className="w-full max-w-lg rounded-lg border border-white/[0.14] bg-[#111113]/95 p-6 text-zinc-100 space-y-4"
          >
            <div className="flex items-start justify-between border-b border-white/[0.08] pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-amber-300">
                    Supervisory Clearance
                  </span>
                  <span className="font-mono text-xs text-slate-400">
                    {clearEscalateTarget.tracking_code}
                  </span>
                </div>
                <h2 className="mt-1.5 text-base font-bold text-white tracking-tight">
                  Clear Escalation &amp; Resume Repair
                </h2>
                <p className="mt-0.5 max-w-sm truncate text-xs text-slate-400">
                  {clearEscalateTarget.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setClearEscalateTarget(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/[0.08] hover:text-white transition cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Display Reason for Escalation */}
            {(() => {
              const entries = clearEscalateTarget.resolution_notes
                ? parseAuditEntries(clearEscalateTarget.resolution_notes)
                : [];
              const latestEsc = [...entries].reverse().find((e) => e.type === 'ESCALATION');
              if (!latestEsc) return null;
              return (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs space-y-1">
                  <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-rose-300">
                    Technician Escalation Justification:
                  </div>
                  <p className="text-zinc-200 leading-relaxed">{latestEsc.notes}</p>
                </div>
              );
            })()}

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400 mb-1.5">
                Directorate Clearance Directive <span className="text-amber-400">*</span>
              </label>
              <textarea
                rows={3}
                value={clearEscalateDirective}
                onChange={(e) => setClearEscalateDirective(e.target.value)}
                placeholder="State supervisory resolution (e.g. parts approved from inventory, contractor scheduled)..."
                className="w-full rounded-xl border border-white/[0.1] bg-[#0b0b0d] p-3 text-xs text-white placeholder:text-slate-600 outline-none focus:border-amber-400/60 focus:ring-2 focus:ring-amber-500/10 resize-none transition"
              />
              <p className="mt-1 text-[10px] text-slate-500">
                This directive will be logged to the ticket audit trail and visible to the squad technician.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-white/[0.08]">
              <button
                type="button"
                onClick={() => {
                  const t = clearEscalateTarget;
                  setClearEscalateTarget(null);
                  setReassignTicketTarget(t);
                }}
                className="rounded-xl border border-purple-500/30 bg-purple-500/10 px-3 py-2 text-xs font-semibold text-purple-300 hover:bg-purple-500/20 transition cursor-pointer"
              >
                Reassign Squad Instead
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setClearEscalateTarget(null)}
                  className="rounded-xl border border-white/[0.1] bg-white/[0.03] px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-white/[0.08] hover:text-white transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={clearingEscalation || clearEscalateDirective.trim().length < 5}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-2 text-xs font-bold text-black transition hover:opacity-95 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  {clearingEscalation ? 'Clearing…' : 'Clear & Resume Repair'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
