import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Heart, X } from 'lucide-react';
import { ALL_PASSES } from '../data';
import { STATION_BY_ID } from '../data/map-topology';
import type { PassItem } from '../types/pass';

const storageKey = 'gtjp_favorites_v1';
const catalog = new Map(ALL_PASSES.map(pass => ['pass:' + pass.id, pass]));
const nameOf = (key: string) => catalog.get(key)?.name ??
  (key.startsWith('station:') && Object.hasOwn(STATION_BY_ID, key.slice(8))
    ? STATION_BY_ID[key.slice(8)].name : undefined);

function read() {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
    return Array.isArray(list) ? [...new Set(list.filter((k): k is string => typeof k === 'string' && !!nameOf(k)))] : [];
  } catch { return []; }
}

const Favorites = createContext<{ list: string[]; toggle: (key: string) => void }>({ list: [], toggle: () => {} });

export function FavoritesProvider({ children, onError }: { children: ReactNode; onError: () => void }) {
  const [list, setList] = useState(read);
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === storageKey || event.key === null) setList(read());
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  function toggle(key: string) {
    const saved = read();
    const next = saved.includes(key) ? saved.filter(item => item !== key) : [key, ...saved];
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setList(next);
    } catch { onError(); }
  }
  return <Favorites.Provider value={{ list, toggle }}>{children}</Favorites.Provider>;
}

export function FavoriteButton({ item }: { item: string }) {
  const { list, toggle } = useContext(Favorites);
  const active = list.includes(item);
  const label = (active ? '取消收藏' : '收藏') + nameOf(item);
  return <button type="button" title={label} aria-label={label} aria-pressed={active}
    className="shrink-0 rounded-full p-2 text-stone-500 transition hover:bg-rose-50 hover:text-[#C9402C] aria-pressed:text-[#C9402C]"
    onClick={e => { e.stopPropagation(); toggle(item); }}>
    <Heart size={16} fill={active ? 'currentColor' : 'none'} />
  </button>;
}

export function FavoritesMenu({ onPass, onStation }: { onPass: (pass: PassItem) => void; onStation: (id: string) => void }) {
  const { list } = useContext(Favorites);
  const modal = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => { if (open) modal.current?.showModal(); }, [open]);
  return <>
    <button aria-label="我的收藏"  title="我的收藏" onClick={() => setOpen(true)}
      className="relative rounded-full p-1.5 text-[#1B365D] transition hover:bg-stone-200">
      <Heart size={17} />
      {!!list.length && <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-[#C9402C]"/>}
    </button>
    {open && <dialog ref={modal} onClose={() => setOpen(false)} aria-label="我的收藏" onClick={e => { if (e.target === modal.current) modal.current.close(); }}
      className="fixed inset-0 m-auto max-h-[80dvh] w-[min(92vw,440px)] rounded-2xl bg-[#FAF9F6] text-[#1B365D] shadow-2xl backdrop:bg-[#122641]/40">
      <div className="p-5">
        <div className="flex items-center justify-between"><h2 className="font-bold">我的收藏 · {list.length}</h2>
          <button aria-label="关闭收藏" onClick={() => modal.current?.close()} className="rounded-full p-2 hover:bg-stone-200"><X size={16}/></button>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-stone-600">{list.length ? '收藏仅保存在当前浏览器。' : '在地图站点或通票详情中点击爱心，即可收藏到这里。'}</p>
        {['station:', 'pass:'].map(prefix => {
          const items = list.filter(key => key.startsWith(prefix));
          return items.length ? <section className="mt-4" key={prefix}>
            <h3 className="mb-1.5 text-xs font-semibold text-stone-600">{prefix === 'pass:' ? '交通通票' : '车站与景点'}</h3>
            {items.map(key => <div key={key} className="mb-1 flex items-center rounded-xl border border-stone-200 bg-white px-2">
              <button className="min-w-0 flex-1 py-3 pl-1 text-left text-sm font-semibold transition hover:text-[#C9402C]"
                onClick={() => { modal.current?.close(); const pass = catalog.get(key); if (pass) onPass(pass); else onStation(key.slice(8)); }}>
                {nameOf(key)}
              </button>
              <FavoriteButton item={key} />
            </div>)}
          </section> : null;
        })}
      </div>
    </dialog>}
  </>;
}
