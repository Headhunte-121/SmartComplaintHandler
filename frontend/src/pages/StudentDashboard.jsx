/**
 * SmartComplaintHandler - Student Portal & Request History Workstation
 * Glossy Obsidian Command Desk Standard with Smoked Black Glass
 */
import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { fetchComplaints, submitFeedback } from '../api/complaints';
import PriorityBadge from '../components/PriorityBadge';
import StatusBadge from '../components/StatusBadge';
import DepartmentBadge from '../components/DepartmentBadge';
import SLACountdownTimer from '../components/SLACountdownTimer';
import CampusMapSelector from '../components/CampusMapSelector';
import SetPasswordModal from '../components/SetPasswordModal';
import {
  GraduationCap, Home, MapPin, KeyRound, Compass, Plus,
  RefreshCw, Search, Star, AlertTriangle, CheckCircle2,
  Clock, ArrowRight, X, Layers, Inbox,
} from 'lucide-react';
import {
  IIITNR_MAP_UPDATED_EVENT,
  getCampusBuildings,
  getHostelBuildings,
  getFloorsForBuilding,
  getRoomsForBuilding,
  inferFloorFromItem,
} from '../data/iiitnrCampusData';

export default function StudentDashboard() {
  const navigate = useNavigate();
  const { currentUser, updateProfile } = useAuth();
  const activeUser = currentUser;

  const [allBuildings, setAllBuildings] = useState(() => getCampusBuildings());
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [showCampusMap, setShowCampusMap] = useState(false);

  const hostelsList = useMemo(() => getHostelBuildings(allBuildings), [allBuildings]);

  const [isResidenceModalOpen, setIsResidenceModalOpen] = useState(false);
  const [selectedHostel, setSelectedHostel] = useState(
    activeUser?.hostel_name || hostelsList[0]?.name || 'Ramanujan House (Boys Hostel)'
  );
  const [selectedFloor, setSelectedFloor] = useState(() => {
    return inferFloorFromItem(activeUser?.room_number) || '2';
  });
  const [selectedRoom, setSelectedRoom] = useState(activeUser?.room_number || '');
  const [customRoomInput, setCustomRoomInput] = useState('');
  const [savingResidence, setSavingResidence] = useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);

  const [selectedTicketForFeedback, setSelectedTicketForFeedback] = useState(null);
  const [ratingScore, setRatingScore] = useState(5);
  const [ratingHover, setRatingHover] = useState(0);
  const [feedbackComments, setFeedbackComments] = useState('');
  const [isSubmittingFeedback, setIsSubmittingFeedback] = useState(false);

  const studentEmail = activeUser?.email || null;

  useEffect(() => {
    const sync = () => setAllBuildings(getCampusBuildings());
    window.addEventListener(IIITNR_MAP_UPDATED_EVENT, sync);
    return () => window.removeEventListener(IIITNR_MAP_UPDATED_EVENT, sync);
  }, []);

  const availableFloors = useMemo(
    () => getFloorsForBuilding(selectedHostel, allBuildings),
    [selectedHostel, allBuildings]
  );

  const availableRooms = useMemo(
    () => getRoomsForBuilding(selectedHostel, selectedFloor, null, allBuildings),
    [selectedHostel, selectedFloor, allBuildings]
  );

  const filteredRooms = useMemo(() => {
    const onlyRooms = availableRooms.filter((r) => r.includes('Room') || r.includes('Suite'));
    return onlyRooms.length > 0 ? onlyRooms : availableRooms;
  }, [availableRooms]);

  const handleSelectHostel = (newHostelName) => {
    setSelectedHostel(newHostelName);
    setCustomRoomInput('');
    const targetFloors = getFloorsForBuilding(newHostelName, allBuildings);
    const validFloorIds = targetFloors.map((f) => String(f.id));
    const nextFloor = validFloorIds.includes(String(selectedFloor))
      ? selectedFloor
      : (targetFloors[0]?.id || '1');
    setSelectedFloor(nextFloor);
    const targetRooms = getRoomsForBuilding(newHostelName, nextFloor, null, allBuildings);
    const roomCandidates = targetRooms.filter((r) => r.includes('Room') || r.includes('Suite'));
    const finalRoomList = roomCandidates.length > 0 ? roomCandidates : targetRooms;
    if (finalRoomList.length > 0) {
      setSelectedRoom(finalRoomList[0]);
    } else {
      setSelectedRoom('');
    }
  };

  const handleSelectFloor = (newFloor) => {
    setSelectedFloor(newFloor);
    setCustomRoomInput('');
    const nextRooms = getRoomsForBuilding(selectedHostel, newFloor, null, allBuildings);
    const roomCandidates = nextRooms.filter((r) => r.includes('Room') || r.includes('Suite'));
    const finalRoomList = roomCandidates.length > 0 ? roomCandidates : nextRooms;
    if (finalRoomList.length > 0) {
      setSelectedRoom(finalRoomList[0]);
    } else {
      setSelectedRoom('');
    }
  };

  useEffect(() => {
    if (filteredRooms.length > 0 && !filteredRooms.includes(selectedRoom) && !customRoomInput) {
      setSelectedRoom(filteredRooms[0]);
    }
  }, [filteredRooms]);

  const loadStudentTickets = async () => {
    if (!studentEmail) {
      setTickets([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await fetchComplaints({ student_email: studentEmail, limit: 100 });
      setTickets(Array.isArray(data) ? data : []);
    } catch (_) {
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStudentTickets();
  }, [studentEmail]);

  const handleSaveResidence = async (e) => {
    e.preventDefault();
    setSavingResidence(true);
    const finalRoom = customRoomInput.trim() || selectedRoom;
    try {
      await updateProfile({
        hostel_name: selectedHostel,
        room_number: finalRoom,
      });
      setIsResidenceModalOpen(false);
    } finally {
      setSavingResidence(false);
    }
  };

  const handleSubmitRating = async (e) => {
    e.preventDefault();
    if (!selectedTicketForFeedback) return;
    setIsSubmittingFeedback(true);
    try {
      const updated = await submitFeedback(
        selectedTicketForFeedback.tracking_code,
        ratingScore,
        feedbackComments,
        activeUser?.name
      );
      setTickets((prev) => prev.map((t) => (t.id === updated.id ? { ...t, ...updated } : t)));
      setSelectedTicketForFeedback(null);
    } finally {
      setIsSubmittingFeedback(false);
    }
  };

  const activeTickets = tickets.filter((t) => t.status !== 'RESOLVED' && t.status !== 'CLOSED');
  const resolvedTickets = tickets.filter((t) => t.status === 'RESOLVED' || t.status === 'CLOSED');
  const ratedTickets = tickets.filter((t) => t.feedback_rating != null);
  const avgSatisfaction =
    ratedTickets.length > 0
      ? (ratedTickets.reduce((sum, t) => sum + t.feedback_rating, 0) / ratedTickets.length).toFixed(1)
      : null;

  const tabFiltered =
    activeTab === 'ACTIVE' ? activeTickets : activeTab === 'RESOLVED' ? resolvedTickets : tickets;

  const displayedTickets = tabFiltered.filter((t) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (t.tracking_code || '').toLowerCase().includes(q) ||
      (t.title || '').toLowerCase().includes(q) ||
      (t.location || '').toLowerCase().includes(q)
    );
  });

  const getStatusBadge = (status) => {
    switch (status) {
      case 'SUBMITTED':
        return 'bg-white/10 text-white border-white/20';
      case 'ASSIGNED':
        return 'bg-purple-500/10 text-purple-400 border-purple-500/30';
      case 'IN_PROGRESS':
        return 'bg-white/10 text-white border-white/20';
      case 'ESCALATED':
        return 'bg-rose-500/10 text-rose-400 border-rose-500/30';
      case 'RESOLVED':
        return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30';
      default:
        return 'bg-white/[0.04] text-zinc-400 border-white/[0.08]';
    }
  };

  const isDayScholar = activeUser?.hostel_name === 'Day Scholar (Off-Campus)';
  const currentHostelLabel = activeUser?.hostel_name
    ? (isDayScholar ? 'Day Scholar' : activeUser.hostel_name)
    : 'Residence Not Set';
  const displayBatch = useMemo(() => {
    const email = activeUser?.email || '';
    const match = email.match(/(\d{2})/);
    if (match) {
      const admissionYear = parseInt(match[1], 10);
      const gradYear = (admissionYear + 4) % 100;
      return `Batch '${gradYear < 10 ? '0' + gradYear : gradYear}`;
    }
    const id = activeUser?.identifier || '';
    const idMatch = id.match(/20(\d{2})/);
    if (idMatch) {
      const gradYear = (parseInt(idMatch[1], 10) + 4) % 100;
      return `Batch '${gradYear < 10 ? '0' + gradYear : gradYear}`;
    }
    return null;
  }, [activeUser?.email, activeUser?.identifier]);

  const currentRoomLabel = isDayScholar
    ? 'Off-Campus'
    : (activeUser?.room_number || 'Not Set');

  const tabs = [
    ['ALL', 'All', tickets.length],
    ['ACTIVE', 'Active', activeTickets.length],
    ['RESOLVED', 'Resolved', resolvedTickets.length],
  ];

  const statusDot = {
    SUBMITTED: 'bg-zinc-400',
    ASSIGNED: 'bg-violet-400',
    IN_PROGRESS: 'bg-amber-400',
    ESCALATED: 'bg-rose-400',
    RESOLVED: 'bg-emerald-400',
    CLOSED: 'bg-zinc-600',
  };

  return (
    <div className="min-h-screen text-zinc-100">
      {/* Page header */}
      <header className="flex h-14 items-center justify-between gap-4 border-b border-white/[0.07] px-4 sm:px-6">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="text-[15px] font-semibold tracking-tight">My requests</h1>
          <span className="hidden sm:inline text-xs text-zinc-500">
            {currentHostelLabel.split(' (')[0]} · {/^\d/.test(currentRoomLabel) ? `Room ${currentRoomLabel}` : currentRoomLabel}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsResidenceModalOpen(true)}
            className="hidden sm:inline-flex h-8 items-center gap-1.5 rounded-md border border-white/[0.09] px-2.5 text-xs font-medium text-zinc-300 hover:bg-white/[0.05] cursor-pointer"
          >
            <Home size={13} /> {activeUser?.hostel_name ? 'Change room' : 'Set room'}
          </button>
          <button
            onClick={() => setShowCampusMap((prev) => !prev)}
            className="hidden sm:inline-flex h-8 items-center gap-1.5 rounded-md border border-white/[0.09] px-2.5 text-xs font-medium text-zinc-300 hover:bg-white/[0.05] cursor-pointer"
          >
            <Compass size={13} /> {showCampusMap ? 'Hide map' : 'Map'}
          </button>
          <button
            onClick={loadStudentTickets}
            className="h-8 w-8 rounded-md border border-white/[0.09] text-zinc-400 hover:bg-white/[0.05] hover:text-white flex items-center justify-center cursor-pointer"
            title="Refresh"
          >
            <RefreshCw size={13} />
          </button>
          <Link
            to="/submit"
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#5e6ad2] px-3 text-xs font-semibold text-white hover:bg-[#6e79e0]"
          >
            <Plus size={13} /> New request
          </Link>
        </div>
      </header>

      {showCampusMap && (
        <div className="border-b border-white/[0.07] bg-[#0b0b0d]">
          <CampusMapSelector
            flush={true}
            selectedBuilding={currentHostelLabel}
            selectedRoom={currentRoomLabel}
            studentSavedHostel={currentHostelLabel}
            studentSavedRoom={currentRoomLabel}
            onSelectBuilding={(bName) => {
              handleSelectHostel(bName);
              setIsResidenceModalOpen(true);
            }}
            onConfirmLocation={(bName, rm) => {
              const params = new URLSearchParams();
              if (bName) params.set('building', bName);
              if (rm) params.set('room', rm);
              navigate(`/submit?${params.toString()}`);
            }}
          />
        </div>
      )}

      {/* Summary strip */}
      <section className="grid grid-cols-3 divide-x divide-white/[0.07] border-b border-white/[0.07]">
        {[
          ['Open', activeTickets.length],
          ['Resolved', resolvedTickets.length],
          ['Avg. rating', avgSatisfaction ? `${avgSatisfaction}` : '—'],
        ].map(([label, value]) => (
          <div key={label} className="px-4 py-4 sm:px-6">
            <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">{label}</div>
            <div className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{value}</div>
          </div>
        ))}
      </section>

      {(!activeUser?.has_password || activeUser?.auth_provider === 'google') && (
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.07] bg-[#5e6ad2]/[0.08] px-4 py-2.5 text-xs sm:px-6">
          <span className="text-zinc-300">Add a password so you can sign in without Google.</span>
          <button
            type="button"
            onClick={() => setIsPasswordModalOpen(true)}
            className="font-semibold text-[#aeb5f0] hover:text-white cursor-pointer"
          >
            Set password
          </button>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-col gap-2 border-b border-white/[0.07] px-4 py-2 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center gap-1">
          {tabs.map(([key, label, count]) => (
            <button
              key={key}
              onClick={() => setActiveTab(key)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
                activeTab === key ? 'bg-white/[0.09] text-white' : 'text-zinc-500 hover:text-zinc-200'
              }`}
            >
              {label} <span className="ml-1 text-zinc-500 tabular-nums">{count}</span>
            </button>
          ))}
        </div>
        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter requests"
            className="h-8 w-full rounded-md border border-white/[0.07] bg-transparent pl-8 pr-2 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#5e6ad2] sm:w-56"
          />
        </div>
      </div>

      {/* List */}
      {loading ? (
        <div className="py-24 text-center text-xs text-zinc-500">Loading requests…</div>
      ) : displayedTickets.length === 0 ? (
        <div className="py-24 text-center">
          <Inbox size={22} className="mx-auto text-zinc-600" />
          <p className="mt-3 text-sm font-medium text-zinc-200">No requests yet</p>
          <p className="mt-1 text-xs text-zinc-500">Report a problem and track it here from triage to repair.</p>
          <Link
            to="/submit"
            className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-md bg-[#5e6ad2] px-3 text-xs font-semibold text-white hover:bg-[#6e79e0]"
          >
            <Plus size={13} /> New request
          </Link>
        </div>
      ) : (
        <ul className="divide-y divide-white/[0.06]">
          {displayedTickets.map((ticket) => {
            const isResolved = ticket.status === 'RESOLVED' || ticket.status === 'CLOSED';
            const hasRating = ticket.feedback_rating != null;
            return (
              <li
                key={ticket.id || ticket.tracking_code}
                className="group flex flex-col gap-2 px-4 py-3 transition-colors hover:bg-white/[0.025] sm:flex-row sm:items-center sm:gap-4 sm:px-6"
              >
                <span className={`hidden sm:block h-2 w-2 shrink-0 rounded-full ${statusDot[ticket.status] || 'bg-zinc-500'}`} />
                <Link
                  to={`/track?code=${ticket.tracking_code}`}
                  className="w-44 shrink-0 font-mono text-xs text-zinc-500 hover:text-zinc-200"
                >
                  {ticket.tracking_code}
                </Link>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-medium text-zinc-100">{ticket.title}</div>
                  <div className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-zinc-500">
                    <MapPin size={11} />
                    <span className="truncate">{ticket.location}</span>
                    <span>·</span>
                    <span>{new Date(ticket.created_at).toLocaleDateString()}</span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                  <PriorityBadge priority={ticket.priority} size="sm" dark={true} />
                  <StatusBadge status={ticket.status} size="sm" />
                  {!isResolved ? (
                    <SLACountdownTimer
                      slaDeadline={ticket.sla_deadline || ticket.target_resolution_date}
                      priority={ticket.priority}
                      status={ticket.status}
                      resolvedAt={ticket.resolved_at}
                      dark={true}
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTicketForFeedback(ticket);
                        setRatingScore(ticket.feedback_rating || 5);
                        setFeedbackComments(ticket.feedback_comments || '');
                      }}
                      className="rounded-md border border-amber-500/30 px-2 py-1 text-xs font-medium text-amber-300 hover:bg-amber-500/10 cursor-pointer"
                    >
                      ★ {hasRating ? `${ticket.feedback_rating}/5` : 'Rate'}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Hostel & Room Modal */}
      {isResidenceModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in"
          onClick={() => setIsResidenceModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl p-6 sm:p-7 shadow-2xl space-y-4 border border-white/[0.14] bg-[#111113]/95 text-zinc-100 relative overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="absolute top-0 left-8 right-8 h-[1px] bg-gradient-to-r from-transparent via-white/20 to-transparent pointer-events-none" />

            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <h3 className="text-base font-black text-white">Select Your Hostel &amp; Room</h3>
              <button
                type="button"
                onClick={() => setIsResidenceModalOpen(false)}
                className="w-7 h-7 rounded-xl font-bold text-xs cursor-pointer flex items-center justify-center transition-colors border border-white/[0.1] bg-white/[0.04] text-zinc-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveResidence} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {hostelsList.map((h) => {
                  const active = selectedHostel === h.name;
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => handleSelectHostel(h.name)}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        active
                          ? 'border-white/40 bg-white/[0.1] shadow-xs'
                          : 'border-white/[0.08] bg-[#07080c] hover:border-white/20'
                      }`}
                    >
                      <div className="text-xs font-bold text-white">
                        {h.shortName}
                      </div>
                      <div className="text-[10px] text-zinc-400">{h.type}</div>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">Floor</label>
                  <select
                    value={selectedFloor}
                    onChange={(e) => handleSelectFloor(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-xs transition-all border border-white/[0.1] bg-[#0b0b0d] text-white focus:border-white/30"
                  >
                    {availableFloors.length > 0 ? (
                      availableFloors.map((f) => (
                        <option key={f.id} value={f.id} className="bg-[#0b0b0d] text-white">
                          {f.label}
                        </option>
                      ))
                    ) : (
                      <option value="1" className="bg-[#0b0b0d] text-white">
                        Floor 1
                      </option>
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">Room Number</label>
                  <select
                    value={selectedRoom}
                    onChange={(e) => {
                      setSelectedRoom(e.target.value);
                      setCustomRoomInput('');
                    }}
                    className="w-full px-3 py-2 rounded-xl text-xs transition-all border border-white/[0.1] bg-[#0b0b0d] text-white focus:border-white/30"
                  >
                    {filteredRooms.length > 0 ? (
                      filteredRooms.map((r) => (
                        <option key={r} value={r} className="bg-[#0b0b0d] text-white">
                          {r}
                        </option>
                      ))
                    ) : (
                      <option value="" className="bg-[#0b0b0d] text-white">
                        No rooms on this floor
                      </option>
                    )}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">Or Custom Room / Spot</label>
                <input
                  type="text"
                  placeholder="e.g. Room 312 or Guest Suite"
                  value={customRoomInput}
                  onChange={(e) => setCustomRoomInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs transition-all border border-white/[0.1] bg-[#0b0b0d] text-white placeholder-zinc-500 focus:border-white/30"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-2 border-t border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setIsResidenceModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-white/[0.08] bg-white/[0.03] text-zinc-400 hover:text-white text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingResidence}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-bold shadow-[0_2px_12px_rgba(59,130,246,0.25)] border border-blue-400/30 transition-all cursor-pointer disabled:opacity-50"
                >
                  {savingResidence ? 'Saving...' : 'Save Room'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Rating Modal */}
      {selectedTicketForFeedback && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in"
          onClick={() => setSelectedTicketForFeedback(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl p-6 sm:p-7 shadow-2xl space-y-4 border border-white/[0.14] bg-[#111113]/95 text-zinc-100 relative overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="absolute top-0 left-8 right-8 h-[1px] bg-gradient-to-r from-transparent via-white/20 to-transparent pointer-events-none" />

            <h3 className="text-base font-black text-white">
              Rate Repair ({selectedTicketForFeedback.tracking_code})
            </h3>
            <form onSubmit={handleSubmitRating} className="space-y-4">
              <div className="flex justify-center space-x-2 py-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRatingScore(star)}
                    onMouseEnter={() => setRatingHover(star)}
                    onMouseLeave={() => setRatingHover(0)}
                    className="text-3xl cursor-pointer"
                  >
                    <span className={(ratingHover || ratingScore) >= star ? 'text-amber-400' : 'text-zinc-700'}>
                      ★
                    </span>
                  </button>
                ))}
              </div>
              <textarea
                rows={3}
                value={feedbackComments}
                onChange={(e) => setFeedbackComments(e.target.value)}
                placeholder="Optional comments regarding work order quality..."
                className="w-full p-3 rounded-xl text-xs resize-none transition-all border border-white/[0.1] bg-[#0b0b0d] text-white placeholder-zinc-500 focus:border-white/30"
              />
              <div className="flex justify-end space-x-2 pt-2 border-t border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setSelectedTicketForFeedback(null)}
                  className="px-4 py-2 rounded-xl border border-white/[0.08] bg-white/[0.03] text-zinc-400 hover:text-white text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingFeedback}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-bold shadow-[0_2px_12px_rgba(59,130,246,0.25)] border border-blue-400/30 transition-all cursor-pointer disabled:opacity-50"
                >
                  Submit Rating
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <SetPasswordModal
        isOpen={isPasswordModalOpen}
        onClose={() => setIsPasswordModalOpen(false)}
      />
    </div>
  );
}
