import { useEffect, useState } from "react";
import SamMascot from "./SamMascot";
import VolumeSlider from "./VolumeSlider";
import { SONGS } from "../data/songs";
import { assetUrl } from "../lib/assetUrl";
import {
  cachedSongIds,
  downloadSongsForOffline,
  musicState,
  offlineCacheAvailable,
  stopMusicByUser,
  subscribeMusic,
  toggleSong,
} from "../lib/music";

interface Props {
  onBack: () => void;
  /** Uložená hlasitost písniček 0–1 (výchozí tiše 0,25). */
  volume: number | undefined;
  onVolumeChange: (value: number) => void;
  /** Jazyk alt textů obrázků skladeb. */
  language?: string;
}

/**
 * „Písničky se Samem" (1.18.8) — vlastní písničky programu:
 * hymna s čísly 150/155/158/112, klidová skladba, znělka a
 * instrumentální skladby bez zpěvu (pochod, klidné místo).
 * Jedna skladba hraje najednou (sdílený přehrávač v lib/music),
 * zastavení je vždy vidět. Písničky jdou uložit pro offline
 * poslech (PWA cache); do instalace se nestahují samy.
 * UX audit 13. 12. 2026 (P2-10): hlasitost a stažení jsou nahoře
 * pod nadpisem (dřív na 3,27 / 3,47 obrazovky), popisy písní
 * jsou pod rozbalením „O písničce" jako texty.
 */
export default function SongsScreen({ onBack, volume, onVolumeChange, language }: Props) {
  const [, setTick] = useState(0);
  const [cached, setCached] = useState<string[]>([]);
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const state = musicState();

  useEffect(() => subscribeMusic(() => setTick((t) => t + 1)), []);
  useEffect(() => {
    let alive = true;
    void cachedSongIds().then((ids) => {
      if (alive) setCached(ids);
    });
    return () => {
      alive = false;
      /* Odchod z obrazovky písničku nezastavuje — hraje dál a
         ovládá se mini přehrávačem nahoře (1.18.8). */
    };
  }, []);

  const allCached = cached.length >= SONGS.length;

  const downloadAll = async () => {
    setDownloading(true);
    setProgress({ done: 0, total: SONGS.length });
    await downloadSongsForOffline((done, total) => setProgress({ done, total }));
    setCached(await cachedSongIds());
    setDownloading(false);
  };

  return (
    <div className="card">
      <div
        style={{
          background: "linear-gradient(180deg, var(--blue-soft), var(--surface-soft))",
          borderRadius: "var(--radius)",
          padding: "10px 12px",
          textAlign: "center",
          marginBottom: 8,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12, textAlign: "left" }}>
          <SamMascot width={56} />
          <div>
            <h2 style={{ margin: "4px 0" }}>Písničky se Samem</h2>
            <p style={{ margin: 0, color: "var(--muted)", fontSize: 17 }}>
              Písničky o číslech, která pomáhají. Písničky se zpěvem jsou česky.
            </p>
          </div>
        </div>
      </div>
      <VolumeSlider value={volume} onChange={onVolumeChange} />
      {offlineCacheAvailable() && (
        <>
          <button type="button" className="btn blue" onClick={downloadAll} disabled={downloading || allCached}>
            {allCached
              ? "✓ Písničky jsou uložené v aplikaci"
              : downloading
                ? `Stahuji písničky… ${progress?.done ?? 0} z ${progress?.total ?? SONGS.length}`
                : "Stáhnout písničky do aplikace"}
          </button>
          <p className="hint-text" style={{ fontSize: 17, margin: "4px 0 0" }}>
            Po stažení hrají i bez internetu.
          </p>
        </>
      )}
      {[
        { heading: "Se zpěvem", songs: SONGS.filter((s) => !s.instrumental) },
        { heading: "Bez zpěvu", songs: SONGS.filter((s) => s.instrumental) },
      ].map((group) => (
        <div key={group.heading}>
          <h3 className="songs-group">{group.heading}</h3>
          <div className="path-cards">
            {group.songs.map((song) => {
          const isCurrent = state.mode === "song" && state.songId === song.id;
          const isPlaying = isCurrent && state.playing;
          return (
            <div key={song.id} className="song-card">
              <div className="song-row">
                <img
                  className="song-img"
                  src={assetUrl(song.image)}
                  alt={language === "sk" ? song.imageAlt.sk : song.imageAlt.cs}
                  width="72"
                  height="54"
                  loading="lazy"
                />
                <button
                  type="button"
                  className="song-play"
                  aria-label={isPlaying ? `Pozastavit: ${song.title}` : `Přehrát: ${song.title}`}
                  onClick={() => toggleSong(song)}
                >
                  <span aria-hidden="true">{isPlaying ? "⏸" : "▶"}</span>
                </button>
                <span className="path-text">
                  {song.title}
                  <small className="path-sub">
                    {song.duration}
                    {cached.includes(song.id) ? " · uloženo v aplikaci" : ""}
                  </small>
                </span>
                {isCurrent && (
                  <button type="button" className="btn ghost small" onClick={stopMusicByUser}>
                    ■ Zastavit
                  </button>
                )}
              </div>
              {/* UX audit 13. 12. 2026 (P2-10): popis písně pod
                  rozbalení jako text, seznam je pak přehledný. */}
              <details className="song-lyrics">
                <summary>{song.lyrics ? "Text písně a o písničce" : "O písničce"}</summary>
                <p className="song-desc" style={{ fontSize: 17 }}>{song.description}</p>
                {song.lyrics ? (
                  <>
                    <p className="hint-text">
                      Návrh textu — v jednotlivých verzích nahrávky se může mírně lišit.
                    </p>
                    <pre data-no-translate>{song.lyrics}</pre>
                  </>
                ) : (
                  <p className="hint-text">Instrumentální skladba bez zpěvu.</p>
                )}
              </details>
            </div>
          );
            })}
          </div>
        </div>
      ))}
      <button type="button" className="btn ghost" onClick={onBack}>
        ← Zpět
      </button>
    </div>
  );
}
