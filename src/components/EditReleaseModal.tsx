import { useState, useEffect, FormEvent } from 'react';
import {
  X,
  FileAudio,
  Image as ImageIcon,
  Sparkles,
  Loader2,
  CheckCircle2,
  Save,
  Volume2,
  ShieldCheck,
} from 'lucide-react';
import { Genre, Track, VoiceTagPosition } from '../types';
import { CoverArt } from './CoverArt';
import { api, ApiError } from '../api/client';

interface EditReleaseModalProps {
  track: Track | null;
  onClose: () => void;
  onSaved: (updated: Track) => void;
  onOpenAiCoverForTrack: (track: Track) => void;
}

export function EditReleaseModal({
  track,
  onClose,
  onSaved,
  onOpenAiCoverForTrack,
}: EditReleaseModalProps) {
  const [title, setTitle] = useState('');
  const [album, setAlbum] = useState('');
  const [year, setYear] = useState('2026');
  const [genre, setGenre] = useState<Genre>('afropop');
  const [city, setCity] = useState('Douala');
  const [duration, setDuration] = useState('03:20');
  const [bpm, setBpm] = useState('112');
  const [musicalKey, setMusicalKey] = useState('');
  const [price, setPrice] = useState('500');
  const [stemsPrice, setStemsPrice] = useState('35000');
  const [exclusivePrice, setExclusivePrice] = useState('120000');
  const [isrcCode, setIsrcCode] = useState('');
  const [rightsHolderName, setRightsHolderName] = useState('');
  const [voiceTagPosition, setVoiceTagPosition] = useState<VoiceTagPosition>('start');

  const [saving, setSaving] = useState(false);
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!track) return;
    setTitle(track.title);
    setAlbum(track.album || '');
    setYear(String(track.year || 2026));
    setGenre(track.genre);
    setCity(track.city);
    setDuration(track.duration);
    setBpm(String(track.bpm || 112));
    setMusicalKey(track.musicalKey || '');
    setPrice(String(track.price));
    setStemsPrice(String(track.beatPrices?.stems ?? Math.round(track.price * 2.2)));
    setExclusivePrice(String(track.beatPrices?.exclusive ?? Math.round(track.price * 6)));
    setIsrcCode(track.isrcCode || '');
    setRightsHolderName(track.rightsHolderName || track.artist);
    setVoiceTagPosition(track.voiceTagPosition || 'start');
    setStatusMsg('');
    setErrorMsg('');
  }, [track]);

  if (!track) return null;

  const isBeat = track.kind === 'beat';

  const handleReplaceCoverFile = async (file: File | null) => {
    if (!file) return;
    setUploadingCover(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await api.uploadTrackCover(track.id, file);
      onSaved(res.track);
      setStatusMsg(`Cover art replaced with "${file.name}" and stored in database.`);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Cover upload failed.');
    } finally {
      setUploadingCover(false);
    }
  };

  const handleReplaceAudioFile = async (file: File | null) => {
    if (!file) return;
    setUploadingAudio(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      // Auto-detect duration from audio file
      const objUrl = URL.createObjectURL(file);
      const probe = new Audio(objUrl);
      probe.addEventListener('loadedmetadata', () => {
        if (Number.isFinite(probe.duration) && probe.duration > 0) {
          const m = Math.floor(probe.duration / 60);
          const s = Math.floor(probe.duration % 60);
          setDuration(`${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`);
        }
        URL.revokeObjectURL(objUrl);
      });
      probe.addEventListener('error', () => URL.revokeObjectURL(objUrl));

      const res = await api.uploadTrackAudio(track.id, file);
      onSaved(res.track);
      setStatusMsg(
        `Replaced HD audio master with "${file.name}" (${(res.sizeBytes / (1024 * 1024)).toFixed(2)} MB).`
      );
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Audio replacement failed.');
    } finally {
      setUploadingAudio(false);
    }
  };

  const handleSaveMetadata = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await api.updateTrack(track.id, {
        title: title.trim(),
        album: album.trim(),
        year: parseInt(year || '2026', 10) || 2026,
        genre,
        city: city.trim() || 'Douala',
        duration: duration.trim(),
        bpm: parseInt(bpm || '112', 10) || 112,
        musicalKey: musicalKey.trim(),
        price: parseInt(price || '500', 10) || 500,
        stemsPrice: isBeat ? parseInt(stemsPrice || '35000', 10) : undefined,
        exclusivePrice: isBeat ? parseInt(exclusivePrice || '120000', 10) : undefined,
        isrcCode: isrcCode.trim(),
        rightsHolderName: rightsHolderName.trim(),
        voiceTagPosition,
      });
      onSaved(res.track);
      setStatusMsg('All release metadata, pricing & streaming info saved live!');
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Could not save metadata.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Manage Release Details"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving && !uploadingAudio && !uploadingCover) onClose();
      }}
    >
      <div className="w-full max-w-2xl rounded-xl bg-white border border-light-outline-variant shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Top Bar */}
        <div className="bg-studio-black text-white px-5 py-4 flex items-center justify-between gap-3 border-b border-studio-border">
          <div className="min-w-0">
            <span className="font-mono text-[10px] uppercase tracking-wider text-studio-red">
              Streaming Release Manager · {isBeat ? 'Producer Beat' : 'Song / Single'}
            </span>
            <h2 className="font-headline text-title-lg text-white truncate">
              Manage &quot;{track.title}&quot;
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close release manager"
            className="w-8 h-8 rounded-md hover:bg-studio-elevated flex items-center justify-center text-studio-muted hover:text-white shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex flex-col gap-5">
          {statusMsg && (
            <div className="rounded-md bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{statusMsg}</span>
            </div>
          )}
          {errorMsg && (
            <div className="rounded-md bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-studio-red">
              {errorMsg}
            </div>
          )}

          {/* Media Assets: Cover Art & Master Audio Replacement */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant p-3.5 flex items-center gap-3.5">
              <CoverArt
                src={track.cover}
                alt={track.title}
                fallbackLabel={track.coverAccent?.label}
                fallbackFrom={track.coverAccent?.from}
                fallbackTo={track.coverAccent?.to}
                className="w-20 h-20 rounded-md object-cover border border-light-outline-variant shrink-0"
              />
              <div className="flex flex-col gap-2 min-w-0 flex-1">
                <p className="font-label text-xs text-light-on-surface">Cover Artwork</p>
                <label className="inline-flex items-center justify-center gap-1.5 rounded bg-studio-black text-white px-3 py-1.5 font-label text-xs hover:bg-studio-red cursor-pointer transition-colors">
                  {uploadingCover ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ImageIcon className="w-3.5 h-3.5" />
                  )}
                  <span>{uploadingCover ? 'Uploading...' : 'Upload New Cover'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    disabled={uploadingCover}
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      e.target.value = '';
                      void handleReplaceCoverFile(f);
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => onOpenAiCoverForTrack(track)}
                  className="inline-flex items-center justify-center gap-1.5 rounded border border-light-outline-variant bg-white px-3 py-1.5 font-label text-xs text-light-on-surface hover:border-studio-red hover:text-studio-red transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Free AI Cover Art</span>
                </button>
              </div>
            </div>

            <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant p-3.5 flex flex-col justify-between gap-2.5">
              <div>
                <p className="font-label text-xs text-light-on-surface flex items-center gap-1.5">
                  <FileAudio className="w-4 h-4 text-studio-red" />
                  <span>HD Master Audio File</span>
                </p>
                <p className="font-body text-[11px] text-light-on-surface-variant mt-1">
                  Replace your track audio anytime with lossless WAV, FLAC, MP3, or M4A (SHA-256 protected).
                </p>
              </div>
              <label className="inline-flex items-center justify-center gap-1.5 rounded bg-studio-red text-white px-3.5 py-2 font-label text-xs hover:bg-studio-red-hover cursor-pointer transition-colors">
                {uploadingAudio ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FileAudio className="w-3.5 h-3.5" />
                )}
                <span>{uploadingAudio ? 'Replacing Master...' : 'Replace Master Audio (WAV/MP3)'}</span>
                <input
                  type="file"
                  accept="audio/*,.wav,.mp3,.flac,.m4a,.ogg"
                  className="hidden"
                  disabled={uploadingAudio}
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    e.target.value = '';
                    void handleReplaceAudioFile(f);
                  }}
                />
              </label>
            </div>
          </div>

          {/* Full Metadata & Streaming Info Form */}
          <form onSubmit={(e) => void handleSaveMetadata(e)} className="flex flex-col gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2 flex flex-col gap-1">
                <label className="font-label text-xs text-light-on-surface-variant">Release Title *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="rounded-md border border-light-outline-variant px-3 py-2 font-body text-sm"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="font-label text-xs text-light-on-surface-variant">Album / EP Name</label>
                <input
                  type="text"
                  value={album}
                  onChange={(e) => setAlbum(e.target.value)}
                  placeholder="e.g. Single or EP Title"
                  className="rounded-md border border-light-outline-variant px-3 py-2 font-body text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-1">
                  <label className="font-label text-xs text-light-on-surface-variant">Release Year</label>
                  <input
                    type="number"
                    min={1960}
                    max={2035}
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                    className="rounded-md border border-light-outline-variant px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="font-label text-xs text-light-on-surface-variant">Duration</label>
                  <input
                    type="text"
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                    placeholder="03:20"
                    className="rounded-md border border-light-outline-variant px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label className="font-label text-xs text-light-on-surface-variant">Genre</label>
                <select
                  value={genre}
                  onChange={(e) => setGenre(e.target.value as Genre)}
                  className="rounded-md border border-light-outline-variant bg-white px-3 py-2 font-body text-sm"
                >
                  <option value="afropop">Afropop / Afrobeats</option>
                  <option value="hiphop">Hip-Hop / Rap</option>
                  <option value="makossa">Makossa</option>
                  <option value="bikutsi">Bikutsi</option>
                  <option value="mbole">Mbole</option>
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label className="font-label text-xs text-light-on-surface-variant">City / Origin</label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="rounded-md border border-light-outline-variant px-3 py-2 font-body text-sm"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="font-label text-xs text-light-on-surface-variant">BPM</label>
                <input
                  type="number"
                  min={60}
                  max={200}
                  value={bpm}
                  onChange={(e) => setBpm(e.target.value)}
                  className="rounded-md border border-light-outline-variant px-3 py-2 font-mono text-sm"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="font-label text-xs text-light-on-surface-variant">Musical Key</label>
                <input
                  type="text"
                  value={musicalKey}
                  onChange={(e) => setMusicalKey(e.target.value)}
                  placeholder="e.g. A Minor / F# Minor"
                  className="rounded-md border border-light-outline-variant px-3 py-2 font-mono text-sm"
                />
              </div>
            </div>

            {/* Pricing */}
            <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="flex flex-col gap-1">
                <label className="font-label text-xs text-light-on-surface-variant">
                  {isBeat ? 'MP3 Lease Price (XAF)' : 'Single Price (XAF)'}
                </label>
                <input
                  type="number"
                  min={100}
                  step={50}
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="rounded-md border border-light-outline-variant bg-white px-3 py-2 font-mono text-sm"
                />
              </div>
              {isBeat && (
                <>
                  <div className="flex flex-col gap-1">
                    <label className="font-label text-xs text-light-on-surface-variant">
                      WAV + Stems Price (XAF)
                    </label>
                    <input
                      type="number"
                      min={1000}
                      step={500}
                      value={stemsPrice}
                      onChange={(e) => setStemsPrice(e.target.value)}
                      className="rounded-md border border-light-outline-variant bg-white px-3 py-2 font-mono text-sm"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="font-label text-xs text-light-on-surface-variant">
                      Exclusive Rights (XAF)
                    </label>
                    <input
                      type="number"
                      min={5000}
                      step={1000}
                      value={exclusivePrice}
                      onChange={(e) => setExclusivePrice(e.target.value)}
                      className="rounded-md border border-light-outline-variant bg-white px-3 py-2 font-mono text-sm"
                    />
                  </div>
                </>
              )}
            </div>

            {/* Publishing Rights & Voice Tag Placement */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="flex flex-col gap-1">
                <label className="font-label text-xs text-light-on-surface-variant flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>ISRC Code</span>
                </label>
                <input
                  type="text"
                  value={isrcCode}
                  onChange={(e) => setIsrcCode(e.target.value)}
                  placeholder="CM-LB1-26-0001"
                  className="rounded-md border border-light-outline-variant px-3 py-2 font-mono text-xs"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-xs text-light-on-surface-variant">
                  Legal Rights Holder
                </label>
                <input
                  type="text"
                  value={rightsHolderName}
                  onChange={(e) => setRightsHolderName(e.target.value)}
                  className="rounded-md border border-light-outline-variant px-3 py-2 font-body text-xs"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-xs text-light-on-surface-variant flex items-center gap-1">
                  <Volume2 className="w-3.5 h-3.5 text-studio-red" />
                  <span>Voice Tag Placement</span>
                </label>
                <select
                  value={voiceTagPosition}
                  onChange={(e) => setVoiceTagPosition(e.target.value as VoiceTagPosition)}
                  className="rounded-md border border-light-outline-variant bg-white px-3 py-2 font-label text-xs"
                >
                  <option value="start">Start of Track</option>
                  <option value="end">End of Track</option>
                  <option value="both">Both Start &amp; End</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-light-outline-variant">
              <button
                type="button"
                onClick={onClose}
                className="rounded-md border border-light-outline-variant px-4 py-2.5 font-label text-xs text-light-on-surface hover:bg-light-surface-container-low"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-md bg-studio-red text-white px-5 py-2.5 font-label text-xs hover:bg-studio-red-hover disabled:opacity-60"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>{saving ? 'Saving...' : 'Save All Changes'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
