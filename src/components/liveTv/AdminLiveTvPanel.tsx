import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Eye,
  Plus,
  RefreshCw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Tv,
  XCircle,
} from 'lucide-react';
import { workersApi } from '../../services/workersApi';
import {
  LiveTvAdvertisement,
  LiveTvAnalyticsSummary,
  LiveTvCategory,
  LiveTvChannel,
  LiveTvDeviceType,
  LiveTvGlobalSettings,
  LiveTvPermissionStatus,
  LiveTvPlaybackEvent,
  LiveTvStreamType,
  TvRewardLedgerEntry,
  TvViewingSession,
} from '../../types/rewards';
import { formatPointsX100000, fromPointsX100000, toPointsX100000 } from '../../utils/points';

const ALL_TV_CATEGORIES = [
  'Bangladesh TV',
  'International TV',
  'Sports TV',
  'News',
  'Entertainment',
  'Documentary',
  'Music',
  'Educational',
  'Other',
];

const PERMISSION_STATUSES: Array<{ value: LiveTvPermissionStatus; label: string }> = [
  { value: 'verified', label: 'Verified (Authorized)' },
  { value: 'pending_verification', label: 'Pending Verification' },
  { value: 'permission_required', label: 'Permission Required' },
  { value: 'broken_unavailable', label: 'Broken / Unavailable' },
  { value: 'rejected', label: 'Rejected' },
];

export type TvAdminSubTab = 'channels' | 'verification' | 'rewards' | 'ads' | 'analytics' | 'settings';

interface AdminLiveTvPanelProps {
  initialSubTab?: TvAdminSubTab;
  onFeedback: (feedback: { ok: boolean; text: string }) => void;
}

const EMPTY_CHANNEL_FORM = {
  id: '',
  name: '',
  logoUrl: '',
  country: 'Bangladesh',
  language: 'Bengali',
  category: 'Bangladesh TV',
  streamType: 'youtube_live' as LiveTvStreamType,
  officialWebsite: '',
  authorizedEmbedUrl: '',
  rightsReference: '',
  permissionStatus: 'pending_verification' as LiveTvPermissionStatus,
  allowedTerritoriesText: 'BD,GLOBAL',
  supportedDevices: ['desktop', 'mobile', 'tv'] as LiveTvDeviceType[],
  isActive: false,
  isFeatured: false,
  sortOrder: 10,
  description: '',
};

export const AdminLiveTvPanel: React.FC<AdminLiveTvPanelProps> = ({
  initialSubTab = 'channels',
  onFeedback,
}) => {
  const [subTab, setSubTab] = useState<TvAdminSubTab>(initialSubTab);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [channels, setChannels] = useState<LiveTvChannel[]>([]);
  const [categories, setCategories] = useState<LiveTvCategory[]>([]);
  const [advertisements, setAdvertisements] = useState<LiveTvAdvertisement[]>([]);
  const [settings, setSettings] = useState<LiveTvGlobalSettings>({
    enabled: true,
    maintenanceMode: false,
    maintenanceMessage: '',
    defaultCategory: 'all',
    enabledCategories: ALL_TV_CATEGORIES,
    featuredChannelIds: [],
    rewardEnabled: true,
    rewardPointsPerBlock_x100000: 100000,
    eligibleSecondsPerBlock: 600,
    dailyActiveLimitMinutes: 0,
    updatedAt: '',
  });
  const [analytics, setAnalytics] = useState<LiveTvAnalyticsSummary>({
    totalViews: 0,
    totalErrors: 0,
    viewsByChannel: {},
    errorsByChannel: {},
    deviceBreakdown: { desktop: 0, mobile: 0, tv: 0 },
    adPlacementViews: {},
  });
  const [recentEvents, setRecentEvents] = useState<LiveTvPlaybackEvent[]>([]);
  const [recentSessions, setRecentSessions] = useState<TvViewingSession[]>([]);
  const [recentRewardLedger, setRecentRewardLedger] = useState<TvRewardLedgerEntry[]>([]);

  const [form, setForm] = useState(EMPTY_CHANNEL_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [previewAdId, setPreviewAdId] = useState<string | null>(null);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await workersApi.adminGetTvOverview();
      setChannels(res.channels || []);
      setCategories(res.categories || []);
      setAdvertisements(res.advertisements || []);
      if (res.settings) setSettings(res.settings);
      if (res.analytics) setAnalytics(res.analytics);
      setRecentEvents(res.recentEvents || []);
      setRecentSessions(res.recentSessions || []);
      setRecentRewardLedger(res.recentRewardLedger || []);
    } catch (err) {
      onFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to load Live TV admin overview.',
      });
    } finally {
      setLoading(false);
    }
  }, [onFeedback]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const verificationQueue = useMemo(
    () => channels.filter((c) => c.permissionStatus !== 'verified' || !c.isActive),
    [channels]
  );

  const handleStartEdit = (ch: LiveTvChannel) => {
    setEditingId(ch.id);
    setForm({
      id: ch.id,
      name: ch.name,
      logoUrl: ch.logoUrl || '',
      country: ch.country || 'Bangladesh',
      language: ch.language || 'Bengali',
      category: ch.category || 'Other',
      streamType: ch.streamType,
      officialWebsite: ch.officialWebsite || '',
      authorizedEmbedUrl: ch.authorizedEmbedUrl || '',
      rightsReference: ch.rightsReference || '',
      permissionStatus: ch.permissionStatus,
      allowedTerritoriesText: (ch.allowedTerritories || ['GLOBAL']).join(','),
      supportedDevices: ch.supportedDevices || ['desktop', 'mobile', 'tv'],
      isActive: Boolean(ch.isActive),
      isFeatured: Boolean(ch.isFeatured),
      sortOrder: Number(ch.sortOrder ?? 10),
      description: ch.description || '',
    });
    setSubTab('channels');
  };

  const handleResetForm = () => {
    setEditingId(null);
    setForm(EMPTY_CHANNEL_FORM);
  };

  const handleSaveChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: Partial<LiveTvChannel> = {
        ...(editingId ? { id: editingId } : form.id.trim() ? { id: form.id.trim() } : {}),
        name: form.name.trim(),
        logoUrl: form.logoUrl.trim(),
        country: form.country.trim(),
        language: form.language.trim(),
        category: form.category,
        streamType: form.streamType,
        officialWebsite: form.officialWebsite.trim(),
        authorizedEmbedUrl: form.authorizedEmbedUrl.trim(),
        rightsReference: form.rightsReference.trim(),
        permissionStatus: form.permissionStatus,
        allowedTerritories: form.allowedTerritoriesText
          .split(',')
          .map((t) => t.trim().toUpperCase())
          .filter(Boolean),
        supportedDevices: form.supportedDevices,
        isActive: form.permissionStatus === 'verified' ? form.isActive : false,
        isFeatured: form.isFeatured,
        sortOrder: Number(form.sortOrder) || 10,
        description: form.description.trim(),
      };

      if (editingId) {
        await workersApi.adminUpdateTvChannel(editingId, payload);
        onFeedback({ ok: true, text: `Updated Live TV channel "${payload.name}".` });
      } else {
        await workersApi.adminCreateTvChannel(payload);
        onFeedback({ ok: true, text: `Created Live TV channel "${payload.name}".` });
      }
      handleResetForm();
      await loadOverview();
    } catch (err) {
      onFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed to save Live TV channel.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatusUpdate = async (
    ch: LiveTvChannel,
    updates: Partial<LiveTvChannel>,
    label: string
  ) => {
    setSaving(true);
    try {
      await workersApi.adminUpdateTvChannel(ch.id, { ...ch, ...updates });
      onFeedback({ ok: true, text: `${ch.name}: ${label}` });
      await loadOverview();
    } catch (err) {
      onFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed to update channel status.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyConnectivity = async (channelId: string) => {
    setSaving(true);
    try {
      const res = await workersApi.adminVerifyTvChannel(channelId);
      onFeedback({ ok: res.reachable, text: res.note });
      await loadOverview();
    } catch (err) {
      onFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Source reachability check failed.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteChannel = async (ch: LiveTvChannel) => {
    setSaving(true);
    try {
      await workersApi.adminDeleteTvChannel(ch.id);
      onFeedback({ ok: true, text: `Removed Live TV channel "${ch.name}".` });
      if (editingId === ch.id) handleResetForm();
      await loadOverview();
    } catch (err) {
      onFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed to delete channel.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAds = async () => {
    setSaving(true);
    try {
      const res = await workersApi.adminUpdateTvAdvertisements(advertisements);
      setAdvertisements(res.advertisements || []);
      onFeedback({ ok: true, text: 'Live TV advertisement placements updated.' });
    } catch (err) {
      onFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed to save advertisement settings.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveGlobalSettings = async () => {
    setSaving(true);
    try {
      const res = await workersApi.adminUpdateTvSettings(settings);
      setSettings(res.settings);
      onFeedback({ ok: true, text: 'Global Live TV settings saved.' });
      await loadOverview();
    } catch (err) {
      onFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed to save Live TV global settings.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveWatchRewards = async () => {
    setSaving(true);
    try {
      const res = await workersApi.updateAdminTvRewardSettings({
        rewardEnabled: settings.rewardEnabled,
        dailyActiveLimitMinutes: Math.max(0, Math.trunc(settings.dailyActiveLimitMinutes || 0)),
        rewardPointsPerBlock_x100000: Math.max(0, Math.trunc(settings.rewardPointsPerBlock_x100000 || 100000)),
        eligibleSecondsPerBlock: Math.max(60, Math.trunc(settings.eligibleSecondsPerBlock || 600)),
      });
      setSettings(res.settings);
      onFeedback({
        ok: true,
        text:
          res.settings.dailyActiveLimitMinutes > 0
            ? `Live TV Watch Rewards saved (${res.settings.dailyActiveLimitMinutes} min/day cap).`
            : 'Live TV Watch Rewards saved (rewards paused until dailyActiveLimitMinutes > 0).',
      });
      await loadOverview();
    } catch (err) {
      onFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed to save Live TV Watch Reward settings.',
      });
    } finally {
      setSaving(false);
    }
  };

  const updateAdRow = (placementId: string, updater: (cur: LiveTvAdvertisement) => LiveTvAdvertisement) => {
    setAdvertisements((prev) => prev.map((a) => (a.placementId === placementId ? updater(a) : a)));
  };

  if (loading) {
    return (
      <div className="glass-surface rounded-3xl p-6 text-xs font-semibold text-[#0B1F45]/70">
        Loading Live TV Management Console...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Live TV Sub-Section Switcher */}
      <div className="glass-surface rounded-3xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#0B1F45] text-white flex items-center justify-center">
            <Tv className="w-4 h-4" />
          </span>
          <div>
            <h3 className="text-base font-bold text-[#0B1F45]">Rewardly Live TV Console</h3>
            <p className="text-[11px] text-[#0B1F45]/60">
              Authorized channels, stream rights queue, Watch Rewards (1 pt / 10 min), ad placements &amp; analytics.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'channels', label: `Channels (${channels.length})`, icon: Tv },
              { id: 'verification', label: `Verification (${verificationQueue.length})`, icon: ShieldCheck },
              { id: 'rewards', label: 'Watch Rewards', icon: Activity },
              { id: 'ads', label: `Ad Placements (${advertisements.length})`, icon: Activity },
              { id: 'analytics', label: 'Analytics', icon: BarChart3 },
              { id: 'settings', label: 'Global Settings', icon: Settings },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 ${
                  subTab === tab.id
                    ? 'bg-[#0B1F45] text-white'
                    : 'bg-[#EAF1FC] text-[#174EA6] hover:bg-[#dce8fb]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* A & B: Channel & Stream Management */}
      {subTab === 'channels' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form onSubmit={handleSaveChannel} className="lg:col-span-5 glass-surface rounded-3xl p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-[#0B1F45]">
                {editingId ? `Edit Channel (${editingId})` : 'Add Authorized Channel'}
              </h4>
              {editingId && (
                <button
                  type="button"
                  onClick={handleResetForm}
                  className="text-[11px] font-semibold text-[#174EA6] hover:underline"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold text-[#0B1F45]/75 mb-1">Channel Name *</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Official News Live"
                  className="w-full h-9 px-3 rounded-xl bg-white border border-[#174EA6]/15"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0B1F45]/75 mb-1">Category *</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full h-9 px-3 rounded-xl bg-white border border-[#174EA6]/15"
                >
                  {ALL_TV_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold text-[#0B1F45]/75 mb-1">Country</label>
                <input
                  type="text"
                  required
                  value={form.country}
                  onChange={(e) => setForm({ ...form, country: e.target.value })}
                  className="w-full h-9 px-3 rounded-xl bg-white border border-[#174EA6]/15"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0B1F45]/75 mb-1">Language</label>
                <input
                  type="text"
                  required
                  value={form.language}
                  onChange={(e) => setForm({ ...form, language: e.target.value })}
                  className="w-full h-9 px-3 rounded-xl bg-white border border-[#174EA6]/15"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold text-[#0B1F45]/75 mb-1">Stream Type *</label>
                <select
                  value={form.streamType}
                  onChange={(e) => setForm({ ...form, streamType: e.target.value as LiveTvStreamType })}
                  className="w-full h-9 px-3 rounded-xl bg-white border border-[#174EA6]/15"
                >
                  <option value="youtube_live">Official YouTube Live</option>
                  <option value="broadcaster_embed">Official Broadcaster Embed</option>
                  <option value="hls_stream">Authorized HLS (.m3u8)</option>
                  <option value="external_only">External Official Website Only</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#0B1F45]/75 mb-1">Permission Status *</label>
                <select
                  value={form.permissionStatus}
                  onChange={(e) =>
                    setForm({ ...form, permissionStatus: e.target.value as LiveTvPermissionStatus })
                  }
                  className="w-full h-9 px-3 rounded-xl bg-white border border-[#174EA6]/15"
                >
                  {PERMISSION_STATUSES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-[#0B1F45]/75 mb-1">Official Website (HTTPS) *</label>
              <input
                type="url"
                required
                value={form.officialWebsite}
                onChange={(e) => setForm({ ...form, officialWebsite: e.target.value })}
                placeholder="https://official-broadcaster.example.com"
                className="w-full h-9 px-3 rounded-xl bg-white border border-[#174EA6]/15 font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#0B1F45]/75 mb-1">
                Authorized Embed / HLS Stream URL {form.streamType === 'external_only' ? '(Optional)' : '(HTTPS) *'}
              </label>
              <input
                type="url"
                required={form.streamType !== 'external_only'}
                value={form.authorizedEmbedUrl}
                onChange={(e) => setForm({ ...form, authorizedEmbedUrl: e.target.value })}
                placeholder="https://www.youtube.com/watch?v=... or https://.../live.m3u8"
                className="w-full h-9 px-3 rounded-xl bg-white border border-[#174EA6]/15 font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#0B1F45]/75 mb-1">Logo URL (HTTPS or /assets/...)</label>
              <input
                type="text"
                value={form.logoUrl}
                onChange={(e) => setForm({ ...form, logoUrl: e.target.value })}
                placeholder="https://.../logo.png"
                className="w-full h-9 px-3 rounded-xl bg-white border border-[#174EA6]/15 font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#0B1F45]/75 mb-1">
                Broadcast Rights / Authorization Reference (Admin Only)
              </label>
              <input
                type="text"
                value={form.rightsReference}
                onChange={(e) => setForm({ ...form, rightsReference: e.target.value })}
                placeholder="License / YouTube official embed policy / broadcaster agreement note"
                className="w-full h-9 px-3 rounded-xl bg-white border border-[#174EA6]/15"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold text-[#0B1F45]/75 mb-1">Allowed Territories</label>
                <input
                  type="text"
                  value={form.allowedTerritoriesText}
                  onChange={(e) => setForm({ ...form, allowedTerritoriesText: e.target.value })}
                  placeholder="BD,GLOBAL"
                  className="w-full h-9 px-3 rounded-xl bg-white border border-[#174EA6]/15 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0B1F45]/75 mb-1">Display Order</label>
                <input
                  type="number"
                  value={form.sortOrder}
                  onChange={(e) => setForm({ ...form, sortOrder: Number(e.target.value) })}
                  className="w-full h-9 px-3 rounded-xl bg-white border border-[#174EA6]/15 font-mono"
                />
              </div>
            </div>

            <div>
              <span className="block font-semibold text-[#0B1F45]/75 mb-1">Supported Devices</span>
              <div className="flex flex-wrap gap-3">
                {(['desktop', 'mobile', 'tv'] as const).map((dev) => {
                  const checked = form.supportedDevices.includes(dev);
                  return (
                    <label key={dev} className="inline-flex items-center gap-1.5 capitalize">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          setForm((prev) => ({
                            ...prev,
                            supportedDevices: checked
                              ? prev.supportedDevices.filter((d) => d !== dev)
                              : [...prev.supportedDevices, dev],
                          }));
                        }}
                      />
                      <span>{dev}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <label className="inline-flex items-center gap-2 font-semibold">
                <input
                  type="checkbox"
                  checked={form.isActive && form.permissionStatus === 'verified'}
                  disabled={form.permissionStatus !== 'verified'}
                  onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                />
                <span>Public Active {form.permissionStatus !== 'verified' ? '(Verify first)' : ''}</span>
              </label>

              <label className="inline-flex items-center gap-2 font-semibold">
                <input
                  type="checkbox"
                  checked={form.isFeatured}
                  onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
                />
                <span>Featured</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full h-10 rounded-xl glossy-primary-btn text-white font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              <span>{editingId ? 'Save Channel Changes' : 'Create Live TV Channel'}</span>
            </button>
          </form>

          {/* Channel List */}
          <div className="lg:col-span-7 glass-surface rounded-3xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#174EA6]/10 flex items-center justify-between">
              <span className="font-bold text-sm text-[#0B1F45]">Configured Live TV Channels ({channels.length})</span>
              <button
                type="button"
                onClick={() => void loadOverview()}
                className="text-xs font-semibold text-[#174EA6] inline-flex items-center gap-1"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Refresh
              </button>
            </div>
            {channels.length === 0 ? (
              <div className="p-6 text-xs text-[#0B1F45]/60">
                No Live TV channels added yet. Add an authorized broadcaster channel using the form.
              </div>
            ) : (
              <div className="divide-y divide-[#174EA6]/10">
                {channels.map((ch) => (
                  <div key={ch.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[#0B1F45]">{ch.name}</span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                            ch.permissionStatus === 'verified'
                              ? 'bg-emerald-50 text-emerald-700'
                              : ch.permissionStatus === 'rejected' || ch.permissionStatus === 'broken_unavailable'
                                ? 'bg-rose-50 text-rose-700'
                                : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {ch.permissionStatus}
                        </span>
                        <span className="text-[11px] text-[#0B1F45]/60">
                          {ch.isActive ? 'Live' : 'Hidden'} · {ch.streamType}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#0B1F45]/65 truncate">
                        {ch.category} · {ch.country} · {ch.language} · Order #{ch.sortOrder}
                      </div>
                      {ch.lastCheckStatus && (
                        <div className="text-[10px] text-[#174EA6] truncate">{ch.lastCheckStatus}</div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleStartEdit(ch)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#EAF1FC] text-[#174EA6] font-semibold"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={saving || ch.permissionStatus !== 'verified'}
                        onClick={() =>
                          void handleQuickStatusUpdate(
                            ch,
                            { isActive: !ch.isActive },
                            !ch.isActive ? 'Activated' : 'Disabled'
                          )
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-[#174EA6]/20 font-semibold disabled:opacity-40"
                      >
                        {ch.isActive ? 'Disable' : 'Enable'}
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleVerifyConnectivity(ch.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-[#174EA6]/20 font-semibold"
                      >
                        Check Site
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleDeleteChannel(ch)}
                        aria-label={`Delete ${ch.name}`}
                        className="p-1.5 rounded-lg text-[#E34B5B] hover:bg-[#E34B5B]/10"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* C: Source Verification Queue */}
      {subTab === 'verification' && (
        <div className="glass-surface rounded-3xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#174EA6]/10 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-[#0B1F45]">Source Rights &amp; Availability Queue</h4>
              <p className="text-[11px] text-[#0B1F45]/60">
                Connectivity HTTP checks never auto-approve broadcast rights. Review rights reference before enabling public playback.
              </p>
            </div>
          </div>
          {verificationQueue.length === 0 ? (
            <div className="p-6 text-xs text-emerald-700 font-semibold">
              All configured channels are verified and active.
            </div>
          ) : (
            <div className="divide-y divide-[#174EA6]/10">
              {verificationQueue.map((ch) => (
                <div key={ch.id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
                  <div className="space-y-1 min-w-0">
                    <div className="font-bold text-[#0B1F45]">
                      {ch.name} <span className="font-mono text-[#0B1F45]/55">({ch.permissionStatus})</span>
                    </div>
                    <div className="text-[11px] font-mono text-[#0B1F45]/65 truncate">
                      Official: {ch.officialWebsite}
                    </div>
                    {ch.rightsReference && (
                      <div className="text-[11px] text-[#174EA6]">Rights note: {ch.rightsReference}</div>
                    )}
                    {ch.lastCheckStatus && (
                      <div className="text-[11px] text-[#0B1F45]/65">{ch.lastCheckStatus}</div>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleVerifyConnectivity(ch.id)}
                      className="px-3 py-1.5 rounded-lg bg-[#EAF1FC] text-[#174EA6] font-semibold"
                    >
                      Run Connectivity Check
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        void handleQuickStatusUpdate(
                          ch,
                          { permissionStatus: 'verified', isActive: true },
                          'Verified & Published'
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-[#16A36A] text-white font-semibold inline-flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Approve &amp; Activate
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        void handleQuickStatusUpdate(
                          ch,
                          { permissionStatus: 'broken_unavailable', isActive: false },
                          'Marked Broken'
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-amber-500 text-white font-semibold inline-flex items-center gap-1"
                    >
                      <ShieldAlert className="w-3.5 h-3.5" />
                      Broken
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        void handleQuickStatusUpdate(
                          ch,
                          { permissionStatus: 'rejected', isActive: false },
                          'Rejected'
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-[#E34B5B] text-white font-semibold inline-flex items-center gap-1"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* C2: Live TV Active Watch Rewards Settings & Ledger */}
      {subTab === 'rewards' && (
        <div className="space-y-6">
          <div className="glass-surface rounded-3xl p-6 space-y-5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-base font-bold text-[#0B1F45]">Live TV Watch Reward Rules</h4>
                <p className="text-[#0B1F45]/60 mt-0.5">
                  Registered users earn {formatPointsX100000(settings.rewardPointsPerBlock_x100000)} pt per {Math.floor((settings.eligibleSecondsPerBlock || 600) / 60)} active minutes. Daily limit defaults to 0 (pending Admin setup) until configured above 0.
                </p>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveWatchRewards()}
                className="min-h-[38px] px-4 py-2 rounded-xl glossy-primary-btn text-white font-semibold disabled:opacity-50"
              >
                Save Watch Reward Settings
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <label className="p-4 rounded-2xl bg-white border border-[#174EA6]/12 flex items-center justify-between">
                <span className="font-bold text-[#0B1F45]">Enable Watch Rewards</span>
                <input
                  type="checkbox"
                  checked={settings.rewardEnabled}
                  onChange={(e) => setSettings({ ...settings, rewardEnabled: e.target.checked })}
                />
              </label>

              <div className="p-4 rounded-2xl bg-white border border-[#174EA6]/12">
                <label className="block font-bold text-[#0B1F45] mb-1">Daily Active Limit (Minutes)</label>
                <input
                  type="number"
                  min={0}
                  max={720}
                  value={settings.dailyActiveLimitMinutes}
                  onChange={(e) =>
                    setSettings({ ...settings, dailyActiveLimitMinutes: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="w-full h-9 px-3 rounded-xl bg-[#F4F7FC] border border-[#174EA6]/15 font-mono"
                />
              </div>

              <div className="p-4 rounded-2xl bg-white border border-[#174EA6]/12">
                <label className="block font-bold text-[#0B1F45] mb-1">Points per Block</label>
                <input
                  type="number"
                  step={0.01}
                  min={0}
                  value={fromPointsX100000(settings.rewardPointsPerBlock_x100000)}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      rewardPointsPerBlock_x100000: toPointsX100000(Number(e.target.value) || 0),
                    })
                  }
                  className="w-full h-9 px-3 rounded-xl bg-[#F4F7FC] border border-[#174EA6]/15 font-mono"
                />
              </div>

              <div className="p-4 rounded-2xl bg-white border border-[#174EA6]/12">
                <label className="block font-bold text-[#0B1F45] mb-1">Seconds per Block</label>
                <input
                  type="number"
                  min={60}
                  step={60}
                  value={settings.eligibleSecondsPerBlock}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      eligibleSecondsPerBlock: Math.max(60, Number(e.target.value) || 600),
                    })
                  }
                  className="w-full h-9 px-3 rounded-xl bg-[#F4F7FC] border border-[#174EA6]/15 font-mono"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="glass-surface rounded-3xl overflow-hidden">
              <div className="px-5 py-4 border-b border-[#174EA6]/10 font-bold text-sm text-[#0B1F45]">
                Recent Watch Reward Ledger ({recentRewardLedger.length})
              </div>
              {recentRewardLedger.length === 0 ? (
                <div className="p-6 text-xs text-[#0B1F45]/60">No Live TV watch rewards credited yet.</div>
              ) : (
                <div className="divide-y divide-[#174EA6]/8 max-h-72 overflow-y-auto">
                  {recentRewardLedger.map((entry) => (
                    <div key={entry.ledgerId} className="px-5 py-3 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-bold text-[#0B1F45]">
                          {entry.channelName} · {entry.blocksAwarded} block(s)
                        </div>
                        <div className="font-mono text-[#0B1F45]/55">
                          UID {entry.userId} · {entry.dhakaDate}
                        </div>
                      </div>
                      <span className="font-mono font-bold text-[#16A36A] tabular-nums">
                        +{formatPointsX100000(entry.pointsAwarded_x100000)} pts
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="glass-surface rounded-3xl overflow-hidden">
              <div className="px-5 py-4 border-b border-[#174EA6]/10 font-bold text-sm text-[#0B1F45]">
                Recent Active Viewing Sessions ({recentSessions.length})
              </div>
              {recentSessions.length === 0 ? (
                <div className="p-6 text-xs text-[#0B1F45]/60">No active viewing sessions logged yet.</div>
              ) : (
                <div className="divide-y divide-[#174EA6]/8 max-h-72 overflow-y-auto">
                  {recentSessions.map((sess) => (
                    <div key={sess.sessionId} className="px-5 py-3 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-bold text-[#0B1F45]">
                          {sess.channelName} ({sess.deviceType})
                        </div>
                        <div className="font-mono text-[#0B1F45]/55">
                          {sess.status} · {sess.eligibleSeconds}s · {sess.dhakaDate}
                        </div>
                      </div>
                      <span className="font-mono font-bold text-[#174EA6] tabular-nums">
                        +{formatPointsX100000(sess.pointsEarned_x100000)} pts
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* D: Advertisement Management (All 6 Placements) */}
      {subTab === 'ads' && (
        <div className="space-y-4">
          <div className="glass-surface rounded-3xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-bold text-[#0B1F45]">Live TV Advertisement Placements</h4>
                <p className="text-[11px] text-[#0B1F45]/60">
                  Configure non-intrusive Adsterra HTTPS placements. Unconfigured placements collapse automatically (zero fake ads, zero rewards).
                </p>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveAds()}
                className="min-h-[38px] px-4 py-2 rounded-xl glossy-primary-btn text-white text-xs font-semibold disabled:opacity-50"
              >
                Save All Placements
              </button>
            </div>

            <div className="space-y-4">
              {advertisements.map((ad) => (
                <div key={ad.placementId} className="rounded-2xl bg-white border border-[#174EA6]/12 p-4 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-[#0B1F45]">{ad.label}</div>
                      <div className="font-mono text-[11px] text-[#0B1F45]/60">
                        {ad.placementId} · Impressions tracked: {analytics.adPlacementViews[ad.placementId] || 0}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="inline-flex items-center gap-1.5 font-semibold">
                        <input
                          type="checkbox"
                          checked={ad.isEnabled}
                          onChange={(e) =>
                            updateAdRow(ad.placementId, (cur) => ({ ...cur, isEnabled: e.target.checked }))
                          }
                        />
                        <span>Enabled</span>
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewAdId((cur) => (cur === ad.placementId ? null : ad.placementId))
                        }
                        className="px-2.5 py-1 rounded-lg bg-[#EAF1FC] text-[#174EA6] font-semibold inline-flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Preview
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                    <div>
                      <label className="block font-semibold text-[#0B1F45]/70 mb-1">Provider</label>
                      <select
                        value={ad.provider}
                        onChange={(e) =>
                          updateAdRow(ad.placementId, (cur) => ({
                            ...cur,
                            provider: e.target.value as 'adsterra' | 'unconfigured',
                            configuration:
                              e.target.value === 'adsterra'
                                ? cur.configuration || {
                                    mode: 'iframe',
                                    key: '',
                                    scriptSrc: '',
                                    format: 'iframe',
                                    width: cur.width || 300,
                                    height: cur.height || 250,
                                  }
                                : null,
                          }))
                        }
                        className="w-full h-9 px-2.5 rounded-xl bg-[#F4F7FC] border border-[#174EA6]/15"
                      >
                        <option value="unconfigured">Disabled / Unconfigured</option>
                        <option value="adsterra">Adsterra (HTTPS Invoke)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block font-semibold text-[#0B1F45]/70 mb-1">Width (px)</label>
                      <input
                        type="number"
                        value={ad.configuration?.width ?? ad.width}
                        onChange={(e) => {
                          const width = Number(e.target.value) || 0;
                          updateAdRow(ad.placementId, (cur) => ({
                            ...cur,
                            width,
                            configuration: cur.configuration ? { ...cur.configuration, width } : null,
                          }));
                        }}
                        className="w-full h-9 px-2.5 rounded-xl bg-[#F4F7FC] border border-[#174EA6]/15 font-mono"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-[#0B1F45]/70 mb-1">Height (px)</label>
                      <input
                        type="number"
                        value={ad.configuration?.height ?? ad.height}
                        onChange={(e) => {
                          const height = Number(e.target.value) || 0;
                          updateAdRow(ad.placementId, (cur) => ({
                            ...cur,
                            height,
                            configuration: cur.configuration ? { ...cur.configuration, height } : null,
                          }));
                        }}
                        className="w-full h-9 px-2.5 rounded-xl bg-[#F4F7FC] border border-[#174EA6]/15 font-mono"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-[#0B1F45]/70 mb-1">Priority</label>
                      <input
                        type="number"
                        value={ad.displayPriority}
                        onChange={(e) =>
                          updateAdRow(ad.placementId, (cur) => ({
                            ...cur,
                            displayPriority: Number(e.target.value) || 1,
                          }))
                        }
                        className="w-full h-9 px-2.5 rounded-xl bg-[#F4F7FC] border border-[#174EA6]/15 font-mono"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-[#0B1F45]/70 mb-1">Mode</label>
                      <select
                        disabled={ad.provider !== 'adsterra'}
                        value={ad.configuration?.mode || 'iframe'}
                        onChange={(e) =>
                          updateAdRow(ad.placementId, (cur) => ({
                            ...cur,
                            configuration: cur.configuration
                              ? { ...cur.configuration, mode: e.target.value as 'iframe' | 'native' }
                              : null,
                          }))
                        }
                        className="w-full h-9 px-2.5 rounded-xl bg-[#F4F7FC] border border-[#174EA6]/15 disabled:opacity-50"
                      >
                        <option value="iframe">Display Banner (atOptions)</option>
                        <option value="native">Native Container</option>
                      </select>
                    </div>
                  </div>

                  {ad.provider === 'adsterra' && ad.configuration && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        value={ad.configuration.key}
                        onChange={(e) =>
                          updateAdRow(ad.placementId, (cur) => ({
                            ...cur,
                            configuration: cur.configuration
                              ? { ...cur.configuration, key: e.target.value }
                              : null,
                          }))
                        }
                        placeholder="Adsterra Placement Key (alphanumeric)"
                        className="h-9 px-3 rounded-xl bg-[#F4F7FC] border border-[#174EA6]/15 font-mono"
                      />
                      <input
                        type="url"
                        value={ad.configuration.scriptSrc}
                        onChange={(e) =>
                          updateAdRow(ad.placementId, (cur) => ({
                            ...cur,
                            configuration: cur.configuration
                              ? { ...cur.configuration, scriptSrc: e.target.value }
                              : null,
                          }))
                        }
                        placeholder="https://.../invoke.js"
                        className="h-9 px-3 rounded-xl bg-[#F4F7FC] border border-[#174EA6]/15 font-mono"
                      />
                    </div>
                  )}

                  {previewAdId === ad.placementId && (
                    <div className="rounded-xl border border-dashed border-[#2878F0]/40 bg-[#EAF1FC]/40 p-3 flex items-center justify-between">
                      <span className="font-mono text-[11px] text-[#174EA6]">
                        Preview Footprint: {ad.configuration?.width ?? ad.width} × {ad.configuration?.height ?? ad.height}px ({ad.provider})
                      </span>
                      <span className="text-[11px] text-[#0B1F45]/60">Non-overlapping safe container</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* E: Live TV Analytics */}
      {subTab === 'analytics' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
            <div className="glass-surface rounded-2xl p-4">
              <div className="text-xs text-[#0B1F45]/60">Channel Views</div>
              <div className="text-2xl font-bold text-[#0B1F45] tabular-nums">{analytics.totalViews}</div>
            </div>
            <div className="glass-surface rounded-2xl p-4">
              <div className="text-xs text-[#0B1F45]/60">Playback Errors</div>
              <div className="text-2xl font-bold text-[#E34B5B] tabular-nums">{analytics.totalErrors}</div>
            </div>
            <div className="glass-surface rounded-2xl p-4">
              <div className="text-xs text-[#0B1F45]/60">Desktop Views</div>
              <div className="text-2xl font-bold text-[#174EA6] tabular-nums">
                {analytics.deviceBreakdown.desktop}
              </div>
            </div>
            <div className="glass-surface rounded-2xl p-4">
              <div className="text-xs text-[#0B1F45]/60">Mobile Views</div>
              <div className="text-2xl font-bold text-[#174EA6] tabular-nums">
                {analytics.deviceBreakdown.mobile}
              </div>
            </div>
            <div className="glass-surface rounded-2xl p-4">
              <div className="text-xs text-[#0B1F45]/60">TV Browser Views</div>
              <div className="text-2xl font-bold text-[#16A36A] tabular-nums">
                {analytics.deviceBreakdown.tv}
              </div>
            </div>
          </div>

          <div className="glass-surface rounded-3xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#174EA6]/10 font-bold text-sm text-[#0B1F45]">
              Popular Channels &amp; Playback Health
            </div>
            <div className="divide-y divide-[#174EA6]/8">
              {channels.map((ch) => (
                <div key={ch.id} className="px-5 py-3 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-bold text-[#0B1F45]">{ch.name}</span>
                    <span className="text-[#0B1F45]/60 ml-2">({ch.category})</span>
                  </div>
                  <div className="font-mono flex items-center gap-4 tabular-nums">
                    <span className="text-[#174EA6] font-bold">
                      {analytics.viewsByChannel[ch.id] || 0} views
                    </span>
                    <span className="text-[#E34B5B] font-semibold">
                      {analytics.errorsByChannel[ch.id] || 0} errors
                    </span>
                  </div>
                </div>
              ))}
              {channels.length === 0 && (
                <div className="p-5 text-xs text-[#0B1F45]/60">No channel analytics recorded yet.</div>
              )}
            </div>
          </div>

          {recentEvents.length > 0 && (
            <div className="glass-surface rounded-3xl overflow-hidden">
              <div className="px-5 py-4 border-b border-[#174EA6]/10 font-bold text-sm text-[#0B1F45]">
                Recent Playback &amp; Error Events ({recentEvents.length})
              </div>
              <div className="divide-y divide-[#174EA6]/8 max-h-64 overflow-y-auto">
                {recentEvents.map((ev) => (
                  <div key={ev.eventId} className="px-5 py-2.5 flex items-center justify-between text-[11px] font-mono">
                    <span>
                      {ev.eventType} · {ev.channelId} · {ev.deviceType}
                      {ev.errorReason ? ` (${ev.errorReason})` : ''}
                    </span>
                    <span className="text-[#0B1F45]/55">{ev.timestamp.slice(0, 19).replace('T', ' ')}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* F: Global Live TV Settings */}
      {subTab === 'settings' && (
        <div className="glass-surface rounded-3xl p-6 space-y-5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="text-base font-bold text-[#0B1F45]">Live TV Global Configuration</h4>
              <p className="text-[#0B1F45]/60 mt-0.5">
                Control module visibility, maintenance mode, enabled categories, and featured channels.
              </p>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveGlobalSettings()}
              className="min-h-[38px] px-4 py-2 rounded-xl glossy-primary-btn text-white font-semibold disabled:opacity-50"
            >
              Save Global Settings
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="p-4 rounded-2xl bg-white border border-[#174EA6]/12 flex items-center justify-between">
              <span className="font-bold text-[#0B1F45]">Enable Rewardly Live TV Module</span>
              <input
                type="checkbox"
                checked={settings.enabled}
                onChange={(e) => setSettings({ ...settings, enabled: e.target.checked })}
              />
            </label>

            <label className="p-4 rounded-2xl bg-white border border-[#174EA6]/12 flex items-center justify-between">
              <span className="font-bold text-[#0B1F45]">Maintenance Mode</span>
              <input
                type="checkbox"
                checked={settings.maintenanceMode}
                onChange={(e) => setSettings({ ...settings, maintenanceMode: e.target.checked })}
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-[#0B1F45] mb-1">Default Selected Category</label>
              <select
                value={settings.defaultCategory}
                onChange={(e) => setSettings({ ...settings, defaultCategory: e.target.value })}
                className="w-full h-10 px-3 rounded-xl bg-white border border-[#174EA6]/15"
              >
                <option value="all">All Categories</option>
                {ALL_TV_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-[#0B1F45] mb-1">Maintenance Message</label>
              <input
                type="text"
                value={settings.maintenanceMessage || ''}
                onChange={(e) => setSettings({ ...settings, maintenanceMessage: e.target.value })}
                className="w-full h-10 px-3 rounded-xl bg-white border border-[#174EA6]/15"
              />
            </div>
          </div>

          <div>
            <span className="block font-bold text-[#0B1F45] mb-2">Enabled Live TV Categories</span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {(categories.length > 0 ? categories.map((c) => c.name) : ALL_TV_CATEGORIES).map((catName) => {
                const enabled = settings.enabledCategories.includes(catName);
                return (
                  <label
                    key={catName}
                    className="p-3 rounded-xl bg-white border border-[#174EA6]/12 flex items-center gap-2 font-semibold"
                  >
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={() =>
                        setSettings((prev) => ({
                          ...prev,
                          enabledCategories: enabled
                            ? prev.enabledCategories.filter((c) => c !== catName)
                            : [...prev.enabledCategories, catName],
                        }))
                      }
                    />
                    <span>{catName}</span>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
