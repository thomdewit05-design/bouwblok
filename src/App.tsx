import { Suspense, lazy, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { exportName, loadData, loadExample, newModel, openModel, pickFile, saveBlob, saveModel } from './engine/fileio';
import { ExamplesDialog } from './Examples';
import { ClaudeLinkButton } from './ClaudeLink';
import { restoreLink } from './engine/claudeLink';
import type { ExampleProject } from './engine/examples';
import { FURNITURE, FURNITURE_GROUPS, findFurniture } from './engine/library';
import { MATERIAL_GROUPS, allMaterials, findMaterial, materialThumb } from './engine/materials';
import { MaterialPhotoDialog, OwnMaterialRelief } from './MaterialPhoto';
import type * as THREE from 'three';
import { addGeneratedModel, importModel } from './engine/models';
import { FurniturePhotoDialog } from './FurniturePhoto';
import { Tour, tourDone } from './Tour';
import { Menu } from './Menu';
import { VersionsDialog } from './Versions';
import { DescribeDialog } from './Describe';
import { backupNow, startBackups } from './engine/backups';
import { onDetect, setNavMode, useNavMode } from './engine/navinput';
// Render-studio (path tracer) en plattegrond pas laden als je ze opent: zo start de app sneller.
const RenderStudioScreen = lazy(() => import('./RenderStudio').then((m) => ({ default: m.RenderStudioScreen })));
const PlanEditor = lazy(() => import('./PlanEditor').then((m) => ({ default: m.PlanEditor })));
const ElevationScreen = lazy(() => import('./Elevations').then((m) => ({ default: m.ElevationScreen })));
import { floorHoles, roofHeight, roofPitch, stairInfo } from './engine/geometry';
import { store, newId, type Obj, type Opening, type RailSide, type RoofType, type ToolId } from './engine/store';
import { Viewport } from './engine/Viewport';
import { copySelection, cutSelection, defaultStep, editMessages, mirrorSelection, paste, repeatSelection } from './engine/edit';
import { fmtNum, parseLengths } from './engine/units';
import { getLang, n_, setLang, t, useLang } from './i18n';

interface ToolDef {
  id: ToolId;
  name: string;
  key: string;
  icon: ReactNode;
}

const TOOL_GROUPS: ToolDef[][] = [
  [{ id: 'select', name: n_('Selecteren'), key: 'V', icon: <path d="M5 3l14 8-6 1.5L10 19z" /> }],
  [
    { id: 'line', name: n_('Lijn'), key: 'L', icon: <path d="M4 19L9 6l7 9 4-8" /> },
    { id: 'rect', name: n_('Rechthoek'), key: 'R', icon: <rect x="4" y="6" width="16" height="12" rx="1" /> },
    { id: 'circle', name: n_('Cirkel'), key: 'C', icon: <circle cx="12" cy="12" r="8" /> },
  ],
  [
    {
      id: 'wall',
      name: n_('Muur'),
      key: 'W',
      icon: (
        <>
          <path d="M3 20V8h18v12" />
          <path d="M3 12h18M3 16h18M8 8v4M15 8v4M11 12v4M6 16v4M17 16v4" />
        </>
      ),
    },
    {
      id: 'room',
      name: n_('Kamer'),
      key: 'K',
      icon: (
        <>
          <rect x="3" y="5" width="18" height="14" />
          <rect x="6" y="8" width="12" height="8" />
        </>
      ),
    },
    {
      id: 'opening',
      name: n_('Deur/raam'),
      key: 'D',
      icon: (
        <>
          <path d="M5 21V3h9v18" />
          <path d="M3 21h18M11 12h.01M16 7h5v6h-5z" />
        </>
      ),
    },
    { id: 'roof', name: n_('Dak'), key: 'A', icon: <path d="M2 13L12 4l10 9M5 11v9h14v-9" /> },
    { id: 'stair', name: n_('Trap'), key: 'U', icon: <path d="M3 20h4v-4h4v-4h4V8h4V4h2" /> },
    {
      id: 'place',
      name: n_('Meubels'),
      key: 'I',
      icon: (
        <>
          <path d="M4 18v-6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v6M4 15h16M6 18v2M18 18v2" />
          <path d="M7 10V7a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v3" />
        </>
      ),
    },
  ],
  [
    {
      id: 'pushpull',
      name: n_('Optrekken'),
      key: 'P',
      icon: (
        <>
          <path d="M4 15l8 4 8-4-8-4z" />
          <path d="M12 3v9M9 6l3-3 3 3" />
        </>
      ),
    },
    {
      id: 'move',
      name: n_('Verplaatsen'),
      key: 'M',
      icon: <path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" />,
    },
    {
      id: 'rotate',
      name: n_('Draaien'),
      key: 'Q',
      icon: <path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5" />,
    },
    {
      id: 'scale',
      name: n_('Schalen'),
      key: 'S',
      icon: (
        <>
          <rect x="4" y="11" width="9" height="9" />
          <path d="M13 4h7v7M20 4l-8 8" />
        </>
      ),
    },
  ],
  [
    {
      id: 'measure',
      name: n_('Meten'),
      key: 'T',
      icon: (
        <>
          <rect x="3" y="8" width="18" height="8" rx="1" />
          <path d="M7 8v3M11 8v4M15 8v3" />
        </>
      ),
    },
    {
      id: 'paint',
      name: n_('Verf'),
      key: 'B',
      icon: (
        <>
          <path d="M4 11l7-7 7 7-7 7z" />
          <path d="M19.5 14.5c0 1.6 1.3 2.6 1.3 3.8a1.3 1.3 0 0 1-2.6 0c0-1.2 1.3-2.2 1.3-3.8z" />
        </>
      ),
    },
  ],
];

const KEY_TO_TOOL: Record<string, ToolId> = Object.fromEntries(
  TOOL_GROUPS.flat().map((tool) => [tool.key.toLowerCase(), tool.id]),
);

const COLORS = [
  { name: n_('Wit'), value: '#f2f0eb' },
  { name: n_('Zand'), value: '#d8d2c4' },
  { name: n_('Beton'), value: '#a7a9a8' },
  { name: n_('Hout'), value: '#b5835a' },
  { name: n_('Donker hout'), value: '#6e4a30' },
  { name: n_('Baksteen'), value: '#a5523d' },
  { name: n_('Dakpan'), value: '#7d3a2c' },
  { name: n_('Gras'), value: '#6f9a5b' },
  { name: n_('Water'), value: '#5b9bc4' },
  { name: n_('Blauw'), value: '#5b84b1' },
  { name: n_('Geel'), value: '#e2b84b' },
  { name: n_('Antraciet'), value: '#3c4043' },
];

const colorName = (hex: string) => {
  const c = COLORS.find((c) => c.value === hex);
  return c ? t(c.name) : hex;
};

function shapeName(o: Obj) {
  if (o.kind === 'furniture') {
    const f = findFurniture(o.item);
    return f ? t(f.name) : t('Meubel');
  }
  if (o.kind === 'model') return t('Geïmporteerd');
  if (o.kind === 'wall') return t('Muur');
  if (o.kind === 'floor') return t('Vloer');
  if (o.kind === 'stair') return t('Trap');
  if (o.kind === 'roof') return t({ flat: n_('Plat dak'), gable: n_('Zadeldak'), shed: n_('Lessenaarsdak') }[o.roof ?? 'gable']);
  if (o.shape === 'cylinder') return o.h > 0 ? t('Cilinder') : t('Cirkel');
  if (o.shape === 'poly') return o.h > 0 ? t('Vrije vorm') : t('Vlak');
  return o.h > 0 ? t('Blok') : t('Rechthoek');
}

function confirmDiscard() {
  const s = store.state;
  return !s.dirty || s.objects.length === 0 || confirm(t('Je hebt wijzigingen die nog niet zijn opgeslagen. Toch doorgaan?'));
}

async function run(action: () => Promise<unknown>) {
  try {
    await action();
  } catch (e) {
    alert(e instanceof Error ? e.message : String(e));
  }
}

export default function App() {
  const state = useSyncExternalStore(store.subscribe, store.getState);
  const lang = useLang();
  const hostRef = useRef<HTMLDivElement>(null);
  const vpRef = useRef<Viewport | null>(null);
  const measureRef = useRef<HTMLInputElement>(null);
  const [measure, setMeasure] = useState('');
  const [studio, setStudio] = useState(false);
  const [planner, setPlanner] = useState<false | 'edit' | 'print' | 'from3d' | 'photo'>(false);
  const [tour, setTour] = useState(() => !tourDone());
  const [versions, setVersions] = useState(false);
  const [elev, setElev] = useState(false);
  useEffect(() => startBackups(), []);
  const nav = useNavMode();
  useEffect(() => {
    const fn = () => vpRef.current?.flash(t('Touchpad herkend: veeg met twee vingers om rond te draaien (met Shift: schuiven) en knijp om te zoomen.'));
    onDetect.add(fn);
    return () => void onDetect.delete(fn);
  }, []);
  const studioOpen = useRef(false);
  const [describe, setDescribe] = useState(false);
  const [examples, setExamples] = useState(false);
  const [furniturePhoto, setFurniturePhoto] = useState(false);
  const [vpReady, setVpReady] = useState<Viewport | null>(null);
  studioOpen.current = studio || !!planner || tour || versions || elev || describe || examples;

  useEffect(() => {
    const vp = new Viewport(hostRef.current!, store);
    vpRef.current = vp;
    restoreLink(vp);
    setVpReady(vp);
    return () => vp.dispose();
  }, []);

  useEffect(() => {
    document.title = `${state.dirty ? '• ' : ''}${state.fileName ?? t('Naamloos')} – Bouwblok`;
  }, [state.dirty, state.fileName, lang]);

  const undo = () => {
    vpRef.current?.cancel();
    store.undo();
  };
  const redo = () => {
    vpRef.current?.cancel();
    store.redo();
  };
  const save = (saveAs = false) => {
    vpRef.current?.cancel();
    run(() => saveModel(saveAs));
  };
  // Desktopprogramma: een .bblok-bestand dat met Bouwblok geopend wordt
  useEffect(
    () =>
      window.bouwblokDesktop?.onOpenFile(({ name, text }) => {
        vpRef.current?.cancel();
        if (!confirmDiscard()) return;
        run(async () => {
          await backupNow();
          let data: unknown;
          try {
            data = JSON.parse(text);
          } catch {
            throw new Error(t('Dit bestand kan ik niet lezen. Is het wel een Bouwblok-bestand (.bblok)?'));
          }
          loadData(data, name);
          vpRef.current?.setView('iso');
        });
      }),
    [],
  );
  const open = () => {
    vpRef.current?.cancel();
    if (confirmDiscard())
      run(async () => {
        await backupNow();
        if (await openModel()) vpRef.current?.setView('iso');
      });
  };
  const importGlb = () => {
    vpRef.current?.cancel();
    run(async () => {
      const file = await pickFile('.glb');
      const vp = vpRef.current;
      if (!file || !vp) return;
      const { obj, note } = await importModel(file, vp.viewCenter());
      store.add(obj);
      store.set({ tool: 'select' });
      vp.flash(
        t('{name} geïmporteerd ({w} × {d} × {h} m).{note} Verplaats het met M.', {
          name: obj.name,
          w: fmtNum(obj.w),
          d: fmtNum(obj.d),
          h: fmtNum(obj.h),
          note,
        }),
      );
    });
  };
  const placePhotoModel = async (model: THREE.Object3D, name: string) => {
    const vp = vpRef.current;
    if (!vp) return;
    const obj = await addGeneratedModel(model, name, vp.viewCenter());
    store.add(obj);
    store.set({ tool: 'select' });
    setFurniturePhoto(false);
    vp.flash(t('{name} geplaatst ({w} × {d} × {h} m). Verplaats het met M, draai het met Q.', { name: obj.name, w: fmtNum(obj.w), d: fmtNum(obj.d), h: fmtNum(obj.h) }));
  };
  const exportGlb = () => {
    vpRef.current?.cancel();
    run(async () => {
      const vp = vpRef.current;
      if (!vp) return;
      if (store.state.objects.length === 0) throw new Error(t('Er is nog niets om te exporteren.'));
      if (await saveBlob(await vp.exportModel(), exportName('.glb'), t('3D-model'), '.glb'))
        vp.flash(t('3D-model opgeslagen. Je kunt het openen in o.a. Blender, SketchUp en Windows 3D Viewer.'));
    });
  };
  const exportPng = () => {
    vpRef.current?.cancel();
    run(async () => {
      const vp = vpRef.current;
      if (!vp) return;
      if (await saveBlob(await vp.exportImage(2), exportName('.png'), t('Afbeelding'), '.png'))
        vp.flash(t('Plaatje opgeslagen (dubbele scherpte, zonder raster).'));
    });
  };
  const startNew = () => {
    vpRef.current?.cancel();
    if (confirmDiscard()) void backupNow().then(() => newModel());
  };

  const openExample = (ex: ExampleProject) => {
    if (!confirmDiscard()) return;
    setExamples(false);
    void backupNow().then(() => {
      loadExample(ex.build(), t(ex.name));
      store.set({ tool: 'select' });
      setTimeout(() => {
        vpRef.current?.setView('iso');
        vpRef.current?.flash(t('Voorbeeld "{name}" geopend. Kijk rond, verander wat je wilt en sla het op als je eigen ontwerp.', { name: t(ex.name) }));
      }, 50);
    });
  };

  // Sneltoetsen. Cijfers gaan vanzelf naar het maatvak.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (studioOpen.current) return; // de render-studio regelt zijn eigen toetsen
      const k = e.key.toLowerCase();
      const ctrl = e.ctrlKey || e.metaKey;
      if (ctrl && k === 's') {
        e.preventDefault();
        save(e.shiftKey);
        return;
      }
      if (ctrl && k === 'o') {
        e.preventDefault();
        open();
        return;
      }
      const t = e.target as HTMLElement;
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') return;
      if (vpRef.current?.handleKey(e)) return;

      if (ctrl && k === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (ctrl && k === 'y') {
        e.preventDefault();
        redo();
      } else if (ctrl && k === 'a') {
        e.preventDefault();
        store.select(store.state.objects.map((o) => o.id));
      } else if (ctrl && (k === 'c' || k === 'x')) {
        if (!store.state.selected.length) return;
        e.preventDefault();
        const n = k === 'c' ? copySelection(store) : cutSelection(store);
        vpRef.current?.flash(k === 'c' ? editMessages.copied(n) : editMessages.cut(n));
      } else if (ctrl && k === 'v') {
        e.preventDefault();
        const n = paste(store);
        vpRef.current?.flash(n ? editMessages.pasted(n) : editMessages.empty());
      } else if (ctrl || e.altKey) {
        return;
      } else if (k === 'escape') {
        if (!vpRef.current?.cancel()) store.select([]);
      } else if (k === 'delete' || k === 'backspace') {
        if (store.state.selected.length) store.remove(store.state.selected);
      } else if (k === ' ') {
        e.preventDefault();
        store.set({ tool: 'select' });
      } else if (KEY_TO_TOOL[k]) {
        store.set({ tool: KEY_TO_TOOL[k] });
      } else if (/^[0-9.,;%-]$/.test(e.key) && !['select', 'paint'].includes(store.state.tool)) {
        measureRef.current?.focus(); // het teken komt daarna in het maatvak terecht
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const submitMeasure = () => {
    if (measure.trim()) vpRef.current?.applyMeasure(measure);
    setMeasure('');
    measureRef.current?.blur();
  };

  const selectedObjs = store.selectedObjects();

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="logo" />
          Bouwblok
        </div>
        <div className="group">
          <Menu
            label={t('Bestand')}
            items={[
              { label: t('Nieuw'), onClick: startNew },
              { label: t('Voorbeeldprojecten…'), onClick: () => setExamples(true), title: t('Een kant-en-klaar ontwerp openen om van te leren of op verder te bouwen') },
              { label: t('Openen…'), hint: 'Ctrl+O', onClick: open },
              { label: t('Opslaan'), hint: 'Ctrl+S', onClick: () => save() },
              { label: t('Opslaan als…'), hint: 'Ctrl+Shift+S', onClick: () => save(true) },
              { label: t('Eerdere versies…'), onClick: () => setVersions(true), title: t('Automatische reservekopieën terugzetten') },
              '-',
              { label: t('3D-model importeren (.glb)…'), onClick: importGlb, title: t('Een 3D-model (.glb) toevoegen, bijv. van Sketchfab of uit Blender') },
              { label: t('Meubel van een foto…'), onClick: () => setFurniturePhoto(true), title: t('Van een foto van een meubel (voorkant, eventueel ook zijkant) een 3D-model maken') },
              { label: t('Exporteren als 3D-model (.glb)'), onClick: exportGlb, title: t('Het hele ontwerp als 3D-bestand (.glb) voor Blender, SketchUp of 3D-printen') },
              { label: t('Exporteren als plaatje (.png)'), onClick: exportPng, title: t('Het huidige beeld als plaatje (.png), zonder raster') },
              '-',
              { label: t('Plattegrond van een foto…'), onClick: () => setPlanner('photo'), title: t('Een foto van een plattegrond op papier inladen; Bouwblok herkent de muren en maakt er een tekening van') },
              { label: t('Plattegrond uit 3D-model maken…'), onClick: () => setPlanner('from3d'), title: t('Maakt een plattegrond van de muren, deuren, ramen, trappen en meubels die je in 3D hebt getekend') },
              { label: t('Plattegrond afdrukken op schaal…'), onClick: () => setPlanner('print'), title: t('Op schaal afdrukken (1:50, 1:100) op A4 of A3, of als PDF opslaan') },
            ]}
          />
          <button onClick={() => save()} title={t('Ctrl+S (Ctrl+Shift+S = opslaan als)')}>
            {t('Opslaan')}
          </button>
        </div>
        <div className="group">
          <button
            title={t('Plattegrond tekenen in 2D (ook over een scan van een bestaand gebouw) en naar 3D sturen')}
            onClick={() => {
              vpRef.current?.cancel();
              setPlanner('edit');
            }}
          >
            {t('Plattegrond')}
          </button>
          <button
            title={t('Typ wat je wilt maken (bijv. "tafel 2 x 1" of "kamer 4 bij 3") en Bouwblok maakt het. Werkt zonder internet.')}
            onClick={() => {
              vpRef.current?.cancel();
              setDescribe(true);
            }}
          >
            ✎ {t('Beschrijven')}
          </button>
          <button
            title={t('Gevels en doorsnedes, vanzelf gemaakt uit je 3D-model')}
            onClick={() => {
              vpRef.current?.cancel();
              if (store.state.objects.length === 0) vpRef.current?.flash(t('Teken eerst iets; daarna kun je er gevels van maken.'));
              else setElev(true);
            }}
          >
            {t('Gevels')}
          </button>
          <button
            className="primary"
            title={t('Maak een realistisch plaatje van je ontwerp')}
            onClick={() => {
              vpRef.current?.cancel();
              if (store.state.objects.length === 0) vpRef.current?.flash(t('Teken eerst iets; daarna kun je er een render van maken.'));
              else setStudio(true);
            }}
          >
            {t('Render')}
          </button>
        </div>
        <div className="group">
          <button onClick={undo} disabled={!state.canUndo} title={`${t('Ongedaan maken')} (Ctrl+Z)`}>
            ↶<span className="wide-only"> {t('Ongedaan maken')}</span>
          </button>
          <button onClick={redo} disabled={!state.canRedo} title={`${t('Opnieuw')} (Ctrl+Y)`}>
            ↷<span className="wide-only"> {t('Opnieuw')}</span>
          </button>
        </div>
        <div className="group">
          <span className="group-label">{t('Bekijk:')}</span>
          <button onClick={() => vpRef.current?.setView('top')}>{t('Boven')}</button>
          <button onClick={() => vpRef.current?.setView('front')}>{t('Voor')}</button>
          <button onClick={() => vpRef.current?.setView('side')}>{t('Zij')}</button>
          <button onClick={() => vpRef.current?.setView('iso')}>3D</button>
          <button onClick={() => vpRef.current?.setView('fit')} title={t('Alles in beeld')}>
            ⤢<span className="wide-only"> {t('Alles in beeld')}</span>
          </button>
        </div>
        <div className="filename" title={state.dirty ? t('Niet opgeslagen wijzigingen') : t('Opgeslagen')}>
          {state.fileName ?? t('Naamloos')}
          {state.dirty && <span className="dirty">●</span>}
        </div>
        <div className="seg small-seg" title={lang === 'en' ? 'Language' : 'Taal'}>
          <button className={lang === 'nl' ? 'sel' : ''} onClick={() => setLang('nl')}>
            NL
          </button>
          <button className={lang === 'en' ? 'sel' : ''} onClick={() => setLang('en')}>
            EN
          </button>
        </div>
        <button className="help-btn" title={t('Rondleiding')} onClick={() => setTour(true)}>
          ?
        </button>
      </header>

      <nav className="toolbar">
        {TOOL_GROUPS.map((group, i) => (
          <div className="toolgroup" key={i}>
            {group.map((tool) => (
              <button
                key={tool.id}
                className={state.tool === tool.id ? 'tool active' : 'tool'}
                onClick={() => store.set({ tool: tool.id })}
                title={`${t(tool.name)} (${tool.key})`}
              >
                <svg viewBox="0 0 24 24">{tool.icon}</svg>
                <span>{t(tool.name)}</span>
                <kbd>{tool.key}</kbd>
              </button>
            ))}
          </div>
        ))}
      </nav>

      <main className="viewport" ref={hostRef} />

      <aside className="sidepanel">
        {state.tool === 'paint' && <PaintPanel />}
        {state.tool === 'place' && <LibraryPanel onPhoto={() => setFurniturePhoto(true)} />}
        <LevelsPanel />
        {(state.tool === 'wall' || state.tool === 'room') && <WallSettings room={state.tool === 'room'} />}
        {state.tool === 'opening' && <OpeningSettings />}
        {state.tool === 'roof' && <RoofSettings />}
        {state.tool === 'stair' && <StairSettings />}
        {state.tool === 'measure' && (
          <section>
            <h2>{t('Hulplijnen')}</h2>
            <p className="empty">
              {state.guides.length === 0
                ? t('Nog geen hulplijnen. Klik een beginpunt, beweeg in een richting en typ een afstand; of Shift+klik het tweede punt.')
                : state.guides.length === 1
                  ? t('{n} hulppunt met hulplijnen.', { n: 1 })
                  : t('{n} hulppunten met hulplijnen.', { n: state.guides.length })}
            </p>
            {state.guides.length > 0 && (
              <button className="wide" onClick={() => store.commitGuides([])}>
                {t('Alle hulplijnen wissen')}
              </button>
            )}
          </section>
        )}
        <section>
          <h2>{t('Objecten')}</h2>
          {state.objects.length === 0 ? (
            <>
              <p className="empty">{t('Nog niets getekend. Kies Lijn, Rechthoek of Cirkel en klik op de grond.')}</p>
              <button className="link-button" onClick={() => setExamples(true)}>
                {t('Of open een voorbeeldproject…')}
              </button>
            </>
          ) : (
            <ul className="objlist">
              {state.objects.map((o) => (
                <li
                  key={o.id}
                  className={state.selected.includes(o.id) ? 'sel' : ''}
                  onClick={(e) => {
                    const sel = state.selected;
                    if (e.shiftKey || e.ctrlKey || e.metaKey)
                      store.select(sel.includes(o.id) ? sel.filter((id) => id !== o.id) : [...sel, o.id]);
                    else store.select([o.id]);
                  }}
                >
                  <span className="swatch" style={{ background: o.color }} />
                  <span className="objname">{o.name}</span>
                  <span className="objsize">
                    {fmtNum(o.w)} × {fmtNum(o.d)}
                    {o.h > 0 ? ` × ${fmtNum(o.h)}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section>
          <h2>{t('Eigenschappen')}</h2>
          {selectedObjs.length === 1 ? (
            <Properties obj={selectedObjs[0]} />
          ) : selectedObjs.length > 1 ? (
            <MultiProperties objs={selectedObjs} />
          ) : (
            <p className="empty">{t('Selecteer een object om de maten te zien.')}</p>
          )}
        </section>
      </aside>

      {tour && <Tour onClose={() => setTour(false)} />}
      {examples && <ExamplesDialog onPick={openExample} onClose={() => setExamples(false)} />}
      {describe && vpRef.current && <DescribeDialog vp={vpRef.current} onClose={() => setDescribe(false)} />}
      {versions && (
        <VersionsDialog
          onClose={() => setVersions(false)}
          onRestored={(msg) => {
            setVersions(false);
            vpRef.current?.setView('iso');
            vpRef.current?.flash(msg);
          }}
        />
      )}
      {state.saveError && (
        <div className="save-warning">
          {t('Let op: tussentijds bewaren lukt niet meer (de opslag van de browser is vol). Sla je ontwerp nu op als bestand.')}
          <button onClick={() => save()}>{t('Opslaan')}</button>
        </div>
      )}
      <Suspense fallback={<div className="loading-screen">{t('Laden…')}</div>}>
      {planner && (
        <PlanEditor
          startPrint={planner === 'print'}
          startFrom3D={planner === 'from3d'}
          startPhoto={planner === 'photo'}
          onClose={() => setPlanner(false)}
          onSent={(msg) => {
            setPlanner(false);
            store.set({ tool: 'select' });
            setTimeout(() => {
              vpRef.current?.setView('iso');
              vpRef.current?.flash(msg);
            }, 50);
          }}
        />
      )}
      {furniturePhoto && <FurniturePhotoDialog onClose={() => setFurniturePhoto(false)} onPlace={placePhotoModel} />}
      {elev && vpRef.current && <ElevationScreen vp={vpRef.current} onClose={() => setElev(false)} />}
      {studio && vpRef.current && <RenderStudioScreen vp={vpRef.current} onClose={() => setStudio(false)} />}
      </Suspense>

      <footer className="statusbar">
        <div className="hint">{state.hint}</div>
        <label className="measure">
          <span>{state.measureLabel}</span>
          <input
            ref={measureRef}
            value={measure}
            placeholder={state.measureLive}
            onChange={(e) => setMeasure(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submitMeasure();
              if (e.key === 'Escape') {
                setMeasure('');
                e.currentTarget.blur();
              }
            }}
          />
        </label>
        <button
          className="nav-mode"
          onClick={() => {
            const next = nav === 'mouse' ? 'touchpad' : 'mouse';
            setNavMode(next);
            vpRef.current?.flash(
              next === 'touchpad'
                ? t('Touchpad: veeg met twee vingers om rond te draaien, met Shift om te schuiven, en knijp om te zoomen. Alt + slepen draait ook.')
                : t('Muis: rechtermuisknop slepen = draaien, wiel ingedrukt slepen = schuiven, scrollen = zoomen.'),
            );
          }}
          title={t('Kies hoe je rondkijkt: met een muis of met een touchpad. Klik om te wisselen.')}
        >
          {nav === 'mouse' ? t('Muis') : t('Touchpad')}
        </button>
        <ClaudeLinkButton vp={vpReady} />
      </footer>
    </div>
  );
}

const parseLength = (t: string) => parseLengths(t)?.[0] ?? null;
const parseDegrees = (t: string) => {
  const v = parseFloat(t.replace('°', '').replace(',', '.'));
  return Number.isFinite(v) ? (v * Math.PI) / 180 : null;
};
const fmtDegrees = (rad: number) => {
  const s = String(Math.round(((rad * 180) / Math.PI) * 10) / 10);
  return getLang() === 'en' ? s : s.replace('.', ',');
};

function Properties({ obj }: { obj: Obj }) {
  const isStair = obj.kind === 'stair';
  const isCyl = obj.shape === 'cylinder' && !isStair;
  const matName = obj.material ? findMaterial(obj.material)?.name : undefined;
  return (
    <div className="props">
      <div className="props-head">
        <TextField label={t('Naam')} value={obj.name} onCommit={(name) => name && store.update(obj.id, { name })} />
        <span className="badge">{shapeName(obj)}</span>
      </div>
      <div className="props-grid">
        <NumField label={isStair ? t('Lengte') : isCyl ? t('Ø breedte') : t('Breedte')} value={obj.w} min={0.01} onCommit={(w) => store.update(obj.id, resizeKeepCenter(obj, w, obj.d))} />
        <NumField label={isStair ? t('Breedte') : isCyl ? t('Ø diepte') : t('Diepte')} value={obj.d} min={0.01} onCommit={(d) => store.update(obj.id, resizeKeepCenter(obj, obj.w, d))} />
        <NumField label={t('Hoogte')} value={obj.h} min={0} onCommit={(h) => store.update(obj.id, { h })} />
      </div>
      <div className="props-grid">
        <NumField label={t('Positie X')} value={obj.x} onCommit={(x) => store.update(obj.id, { x })} />
        <NumField label={t('Positie Z')} value={obj.z} onCommit={(z) => store.update(obj.id, { z })} />
        <NumField label={t('Boven grond')} value={obj.y} min={0} onCommit={(y) => store.update(obj.id, { y })} />
      </div>
      <div className="props-grid">
        <NumField
          label={t('Draaiing')}
          value={obj.rot}
          unit="°"
          parse={parseDegrees}
          format={fmtDegrees}
          onCommit={(rot) => store.update(obj.id, { rot: Math.atan2(Math.sin(rot), Math.cos(rot)) })}
        />
      </div>
      {obj.kind === 'wall' && <WallOpenings wall={obj} />}
      {obj.kind === 'roof' && <RoofProps roof={obj} />}
      {isStair && <StairProps stair={obj} />}
      {obj.kind === 'floor' && <FloorHolesNote floor={obj} />}
      {obj.kind !== 'furniture' && obj.kind !== 'model' && (
        <div className="field">
          <span>
            {t('Materiaal')}
            {matName ? `: ${t(matName)}` : ''}
          </span>
          <div className="materials small">
            <button
              className={!obj.material ? 'mat sel' : 'mat'}
              title={t('Geen materiaal: alleen kleur')}
              onClick={() => store.update(obj.id, { material: undefined, faces: undefined })}
            >
              <span className="thumb plain" style={{ background: obj.color }} />
            </button>
            {allMaterials().map((m) => (
              <button
                key={m.id}
                title={t(m.name)}
                className={m.id === obj.material ? 'mat sel' : 'mat'}
                onClick={() => store.update(obj.id, { material: m.id, faces: undefined })}
              >
                <img className="thumb" src={materialThumb(m.id)} alt="" />
              </button>
            ))}
          </div>
        </div>
      )}
      {obj.kind !== 'furniture' && obj.kind !== 'model' && <div className="field">
        <span>{t('Kleur')}</span>
        <div className="colors">
          {COLORS.map((c) => (
            <button
              key={c.value}
              title={t(c.name)}
              className={c.value === obj.color ? 'color sel' : 'color'}
              style={{ background: c.value }}
              onClick={() => store.update(obj.id, { color: c.value, material: undefined, faces: undefined })}
            />
          ))}
        </div>
      </div>}
      <EditActions objs={[obj]} />
    </div>
  );
}

// ------------------------------------------------------------------ bouwen

const ROOF_TYPES: { id: RoofType; name: string }[] = [
  { id: 'gable', name: n_('Zadeldak') },
  { id: 'shed', name: n_('Lessenaar') },
  { id: 'flat', name: n_('Plat') },
];

function Seg<T extends string>({ value, options, onChange }: { value: T; options: { id: T; name: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="seg">
      {options.map((o) => (
        <button key={o.id} className={o.id === value ? 'sel' : ''} onClick={() => onChange(o.id)}>
          {t(o.name)}
        </button>
      ))}
    </div>
  );
}

function LevelsPanel() {
  const s = useSyncExternalStore(store.subscribe, store.getState);
  const levels = [...s.levels].reverse(); // bovenste verdieping bovenaan
  const active = store.activeLevelObj();
  const top = s.levels[s.levels.length - 1];
  return (
    <section>
      <h2>{t('Verdiepingen')}</h2>
      <ul className="levels">
        {levels.map((l) => {
          const hidden = s.hiddenLevels.includes(l.id);
          const count = s.objects.filter((o) => o.level === l.id).length;
          return (
            <li key={l.id} className={l.id === s.activeLevel ? 'sel' : ''} onClick={() => store.setActiveLevel(l.id)}>
              <button
                className="eye"
                title={l.id === s.activeLevel ? t('De actieve verdieping is altijd zichtbaar') : hidden ? t('Tonen') : t('Verbergen')}
                disabled={l.id === s.activeLevel}
                onClick={(e) => {
                  e.stopPropagation();
                  store.toggleLevel(l.id);
                }}
              >
                {hidden ? '◌' : '●'}
              </button>
              <span className="objname">{t(l.name)}</span>
              <span className="objsize">
                {fmtNum(l.y)} m · {count}
              </span>
            </li>
          );
        })}
      </ul>
      <div className="props-actions">
        <button onClick={() => store.addLevel()}>{t('+ Verdieping')}</button>
        {s.levels.length > 1 && active.id === top.id && (
          <button
            className="danger"
            onClick={() => {
              const n = s.objects.filter((o) => o.level === active.id).length;
              if (n === 0 || confirm(t('{name} verwijderen, met alles wat erop staat ({n} objecten)?', { name: t(active.name), n })))
                store.removeLevel(active.id);
            }}
          >
            {t('Verwijderen')}
          </button>
        )}
      </div>
      <p className="empty small">
        {t('Je tekent op de actieve verdieping ({name}, vloer op {y} m).', { name: t(active.name), y: fmtNum(active.y) })}
      </p>
    </section>
  );
}

function WallSettings({ room }: { room: boolean }) {
  const b = useSyncExternalStore(store.subscribe, store.getState).build;
  return (
    <section>
      <h2>{room ? t('Kamer') : t('Muur')}</h2>
      <div className="props-grid two">
        <NumField label={t('Muurdikte')} value={b.wallT} min={0.02} onCommit={(wallT) => store.setBuild({ wallT })} />
        <NumField label={t('Muurhoogte')} value={b.wallH} min={0.1} onCommit={(wallH) => store.setBuild({ wallH })} />
      </div>
      <p className="empty small">
        {room
          ? t('Trek een rechthoek: dat is de binnenmaat. Er komen een vloer en vier muren omheen.')
          : t('Je klikt het hart van de muur. Klik op het beginpunt om de muren rond te maken.')}
      </p>
    </section>
  );
}

function OpeningSettings() {
  const b = useSyncExternalStore(store.subscribe, store.getState).build;
  const door = b.openingType === 'door';
  return (
    <section>
      <h2>{t('Deur of raam')}</h2>
      <Seg
        value={b.openingType}
        options={[
          { id: 'door', name: n_('Deur') },
          { id: 'window', name: n_('Raam') },
        ]}
        onChange={(openingType) => store.setBuild({ openingType })}
      />
      {door ? (
        <div className="props-grid two">
          <NumField label={t('Breedte')} value={b.doorW} min={0.3} onCommit={(doorW) => store.setBuild({ doorW })} />
          <NumField label={t('Hoogte')} value={b.doorH} min={0.5} onCommit={(doorH) => store.setBuild({ doorH })} />
        </div>
      ) : (
        <div className="props-grid">
          <NumField label={t('Breedte')} value={b.windowW} min={0.2} onCommit={(windowW) => store.setBuild({ windowW })} />
          <NumField label={t('Hoogte')} value={b.windowH} min={0.2} onCommit={(windowH) => store.setBuild({ windowH })} />
          <NumField label={t('Borstwering')} value={b.windowSill} min={0} onCommit={(windowSill) => store.setBuild({ windowSill })} />
        </div>
      )}
      <p className="empty small">
        {door ? t('Een standaard binnendeur is 0,9 × 2,1 m.') : t('Borstwering = hoogte van de vloer tot de onderkant van het raam.')}
      </p>
    </section>
  );
}

function RoofSettings() {
  const b = useSyncExternalStore(store.subscribe, store.getState).build;
  return (
    <section>
      <h2>{t('Dak')}</h2>
      <Seg value={b.roofType} options={ROOF_TYPES} onChange={(roofType) => store.setBuild({ roofType })} />
      <div className="props-grid two">
        {b.roofType !== 'flat' && (
          <NumField
            label={t('Helling')}
            value={b.roofPitch}
            unit="°"
            min={5}
            parse={parseNum}
            format={(v) => fmtNum(v, 0)}
            onCommit={(roofPitch) => store.setBuild({ roofPitch: Math.min(75, roofPitch) })}
          />
        )}
        <NumField label={t('Overstek')} value={b.roofOverhang} min={0} onCommit={(roofOverhang) => store.setBuild({ roofOverhang })} />
      </div>
    </section>
  );
}

const RAIL_SIDES: { id: RailSide; name: string }[] = [
  { id: 'none', name: n_('Geen') },
  { id: 'left', name: n_('Links') },
  { id: 'right', name: n_('Rechts') },
  { id: 'both', name: n_('Beide') },
];

function StairSettings() {
  const b = useSyncExternalStore(store.subscribe, store.getState).build;
  return (
    <section>
      <h2>{t('Trap')}</h2>
      <div className="props-grid two">
        <NumField label={t('Breedte')} value={b.stairW} min={0.5} onCommit={(stairW) => store.setBuild({ stairW })} />
        <NumField label={t('Aantrede')} value={b.stairGoing} min={0.15} onCommit={(stairGoing) => store.setBuild({ stairGoing: Math.min(0.4, stairGoing) })} />
      </div>
      <div className="field">
        <span>{t('Leuning (naar boven lopend)')}</span>
        <Seg value={b.stairRail} options={RAIL_SIDES} onChange={(stairRail) => store.setBuild({ stairRail })} />
      </div>
      <p className="empty small">
        {t('De trap loopt vanzelf tot de volgende verdieping, met treden van hoogstens 18,8 cm. Aantrede = hoe diep een trede is; 22 tot 25 cm loopt prettig.')}
      </p>
    </section>
  );
}

/** Uitleg en controle van een trap: aantal treden, optrede en aantrede. */
function StairProps({ stair }: { stair: Obj }) {
  const info = stairInfo(stair);
  const cm = (v: number) => fmtNum(v * 100, 1) + ' cm';
  const pace = 2 * info.rise + info.going; // staplengte
  const problems: string[] = [];
  if (info.rise > 0.1885) problems.push(t('De treden zijn hoger dan 18,8 cm: dat is te steil. Neem meer treden.'));
  if (info.going < 0.22) problems.push(t('De treden zijn minder dan 22 cm diep. Maak de trap langer of neem minder treden.'));
  if (pace < 0.57 || pace > 0.65) problems.push(t('Deze trap loopt niet prettig: twee keer de optrede plus de aantrede hoort tussen 57 en 65 cm te liggen (nu {v}).', { v: cm(pace) }));
  return (
    <div className="field">
      <span>{t('Trap')}</span>
      <p className="empty small">
        {t('{n} treden · optrede {r} · aantrede {g}', { n: info.n, r: cm(info.rise), g: cm(info.going) })}
      </p>
      <div className="props-grid two">
        <NumField
          label={t('Treden')}
          value={info.n}
          unit=""
          min={2}
          parse={parseNum}
          format={(v) => fmtNum(v, 0)}
          onCommit={(n) => store.update(stair.id, { steps: Math.max(2, Math.min(60, Math.round(n))) })}
        />
      </div>
      <span>{t('Leuning (naar boven lopend)')}</span>
      <Seg value={stair.rail ?? 'right'} options={RAIL_SIDES} onChange={(rail) => store.update(stair.id, { rail })} />
      {problems.map((p) => (
        <p key={p} className="empty small warn">
          {p}
        </p>
      ))}
    </div>
  );
}

function FloorHolesNote({ floor }: { floor: Obj }) {
  const objects = useSyncExternalStore(store.subscribe, store.getState).objects;
  const n = floorHoles(floor, objects).length;
  if (!n) return null;
  return (
    <p className="empty small">
      {n === 1 ? t('Deze vloer heeft een trapgat: daar komt een trap doorheen.') : t('Deze vloer heeft {n} trapgaten.', { n })}
    </p>
  );
}

const parseNum = (t: string) => {
  const v = parseFloat(t.replace('°', '').replace(',', '.'));
  return Number.isFinite(v) ? v : null;
};

function WallOpenings({ wall }: { wall: Obj }) {
  const ops = wall.openings ?? [];
  const change = (id: string, patch: Partial<Opening>) =>
    store.update(wall.id, { openings: ops.map((o) => (o.id === id ? { ...o, ...patch } : o)) });
  return (
    <div className="field">
      <span>
        {t('Deuren en ramen')} {ops.length === 0 && t('– nog geen (gebruik Deur/raam, D)')}
      </span>
      {ops.map((op, i) => (
        <div className="opening" key={op.id}>
          <div className="opening-head">
            <strong>
              {op.type === 'door' ? t('Deur {n}', { n: i + 1 }) : t('Raam {n}', { n: i + 1 })}
            </strong>
            <button className="link danger" onClick={() => store.update(wall.id, { openings: ops.filter((o) => o.id !== op.id) })}>
              {t('Weghalen')}
            </button>
          </div>
          <div className="props-grid">
            <NumField label={t('Vanaf begin')} value={op.x} min={0} onCommit={(x) => change(op.id, { x })} />
            <NumField label={t('Breedte')} value={op.w} min={0.1} onCommit={(w) => change(op.id, { w })} />
            <NumField label={t('Hoogte')} value={op.h} min={0.1} onCommit={(h) => change(op.id, { h })} />
          </div>
          {op.type === 'window' && (
            <div className="props-grid">
              <NumField label={t('Borstwering')} value={op.y} min={0} onCommit={(y) => change(op.id, { y })} />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function RoofProps({ roof }: { roof: Obj }) {
  const type = roof.roof ?? 'gable';
  return (
    <div className="field">
      <span>{t('Soort dak')}</span>
      <Seg
        value={type}
        options={ROOF_TYPES}
        onChange={(t) => store.update(roof.id, { roof: t, h: roofHeight(t, roof.d, roofPitch(roof) || store.state.build.roofPitch) })}
      />
      {type !== 'flat' && (
        <div className="props-grid two">
          <NumField
            label={t('Helling')}
            value={roofPitch(roof)}
            unit="°"
            min={5}
            parse={parseNum}
            format={(v) => fmtNum(v, 0)}
            onCommit={(p) => store.update(roof.id, { h: roofHeight(type, roof.d, p) })}
          />
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ verf en bibliotheek

function PaintPanel() {
  const s = useSyncExternalStore(store.subscribe, store.getState);
  const [tab, setTab] = useState<'mat' | 'color'>(s.paintMaterial ? 'mat' : 'color');
  const [photo, setPhoto] = useState(false);
  const own = allMaterials().filter((m) => m.group === 'Eigen');
  const matName = s.paintMaterial ? findMaterial(s.paintMaterial)?.name : undefined;
  const chosen = s.paintMaterial ? (matName ? t(matName) : '') : colorName(s.paintColor);
  return (
    <section>
      <h2>{t('Verf')}</h2>
      <Seg
        value={tab}
        options={[
          { id: 'mat', name: n_('Materialen') },
          { id: 'color', name: n_('Kleuren') },
        ]}
        onChange={setTab}
      />
      {tab === 'mat' ? (
        <>
        <div className="matgroup">
          <h3>{t('Eigen')}</h3>
          <div className="materials">
            {own.map((m) => (
              <div key={m.id} className="own-mat">
                <button
                  title={t(m.name)}
                  className={m.id === s.paintMaterial ? 'mat sel' : 'mat'}
                  onClick={() => store.set({ paintMaterial: m.id })}
                >
                  <img className="thumb" src={materialThumb(m.id)} alt="" />
                  <span>{m.name}</span>
                </button>
                <button
                  className="own-remove"
                  title={t('Dit eigen materiaal weghalen')}
                  onClick={() => {
                    if (!confirm(t('"{name}" weghalen? Wat ermee geverfd is, krijgt weer zijn eigen kleur.', { name: m.name }))) return;
                    if (s.paintMaterial === m.id) store.set({ paintMaterial: null });
                    store.removeAsset(m.id);
                  }}
                >
                  ×
                </button>
              </div>
            ))}
            <button className="mat add-mat" onClick={() => setPhoto(true)} title={t('Een foto van een tegel, plank of steen omzetten naar een materiaal')}>
              <span className="thumb plus">+</span>
              <span>{t('Van een foto…')}</span>
            </button>
          </div>
          {own.some((m) => m.id === s.paintMaterial) && <OwnMaterialRelief key={s.paintMaterial!} id={s.paintMaterial!} />}
        </div>
        {MATERIAL_GROUPS.map((g) => (
          <div key={g} className="matgroup">
            <h3>{t(g)}</h3>
            <div className="materials">
              {allMaterials().filter((m) => m.group === g).map((m) => (
                <button
                  key={m.id}
                  title={t(m.name)}
                  className={m.id === s.paintMaterial ? 'mat sel' : 'mat'}
                  onClick={() => store.set({ paintMaterial: m.id })}
                >
                  <img className="thumb" src={materialThumb(m.id)} alt="" />
                  <span>{t(m.name)}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
        </>
      ) : (
        <div className="palette">
          {COLORS.map((c) => (
            <button
              key={c.value}
              className={!s.paintMaterial && c.value === s.paintColor ? 'paint sel' : 'paint'}
              onClick={() => store.set({ paintColor: c.value, paintMaterial: null })}
            >
              <span className="swatch big" style={{ background: c.value }} />
              {t(c.name)}
            </button>
          ))}
        </div>
      )}
      {photo && (
        <MaterialPhotoDialog
          onClose={() => setPhoto(false)}
          onMade={(id) => {
            setPhoto(false);
            store.set({ paintMaterial: id });
          }}
        />
      )}
      <p className="empty small">{t('Gekozen: {name}. Klik op een vlak om alleen dat vlak te verven (bijv. alleen de binnenkant van een muur). Ctrl+klik = het hele object.', { name: chosen })}</p>
    </section>
  );
}

function LibraryPanel({ onPhoto }: { onPhoto: () => void }) {
  const s = useSyncExternalStore(store.subscribe, store.getState);
  return (
    <section>
      <h2>{t('Meubels')}</h2>
      <button className="wide photo-furniture" onClick={onPhoto} title={t('Van een foto van een meubel (voorkant, eventueel ook zijkant) een 3D-model maken')}>
        {t('+ Meubel van een foto…')}
      </button>
      {FURNITURE_GROUPS.map((g) => (
        <div key={g} className="matgroup">
          <h3>{t(g)}</h3>
          <div className="library">
            {FURNITURE.filter((f) => f.group === g).map((f) => (
              <button
                key={f.id}
                className={f.id === s.placeItem ? 'item sel' : 'item'}
                onClick={() => store.set({ placeItem: f.id })}
                title={`${fmtNum(f.w)} × ${fmtNum(f.d)} × ${fmtNum(f.h)} m`}
              >
                {t(f.name)}
              </button>
            ))}
          </div>
        </div>
      ))}
      <p className="empty small">
        {t('Typ breedte;diepte;hoogte om een andere maat te kiezen. Na het plaatsen kun je de maat ook bij Eigenschappen veranderen.')}
      </p>
    </section>
  );
}

/** Kopiëren, spiegelen, herhalen en verwijderen voor de selectie. */
function EditActions({ objs }: { objs: Obj[] }) {
  const ids = objs.map((o) => o.id);
  const key = ids.join(',');
  const [repeat, setRepeat] = useState(false);
  const [count, setCount] = useState(3);
  const [step, setStep] = useState(() => defaultStep(objs));
  // Andere selectie: afstand opnieuw voorstellen
  useEffect(() => setStep(defaultStep(objs)), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const duplicate = () => {
    store.select(ids);
    repeatSelection(store, 1, step.dx || defaultStep(objs).dx, step.dz);
  };
  return (
    <>
      <div className="props-actions">
        <button onClick={duplicate} title={t('Een kopie ernaast (Ctrl+C en Ctrl+V kan ook)')}>
          {t('Kopie maken')}
        </button>
        <button className="danger" onClick={() => store.remove(ids)}>
          {t('Verwijderen')}
        </button>
      </div>
      <div className="props-actions">
        <button onClick={() => mirrorSelection(store, 'x')} title={t('Links en rechts omwisselen')}>
          ⇆ {t('Spiegelen')}
        </button>
        <button onClick={() => mirrorSelection(store, 'z')} title={t('Voor en achter omwisselen')}>
          ⇅ {t('Spiegelen')}
        </button>
        <button className={repeat ? 'sel' : ''} onClick={() => setRepeat(!repeat)} title={t('Een rij kopieën maken, bijvoorbeeld palen of ramen')}>
          {t('Herhalen…')}
        </button>
      </div>
      {repeat && (
        <div className="field repeat-box">
          <span>{t('Herhalen in een rij')}</span>
          <div className="props-grid">
            <NumField label={t('Aantal kopieën')} value={count} unit="" min={1} parse={parseNum} format={(v) => fmtNum(v, 0)} onCommit={(v) => setCount(Math.max(1, Math.min(100, Math.round(v))))} />
            <NumField label={t('Afstand X')} value={step.dx} onCommit={(dx) => setStep({ ...step, dx })} />
            <NumField label={t('Afstand Z')} value={step.dz} onCommit={(dz) => setStep({ ...step, dz })} />
          </div>
          <p className="empty small">{t('Afstand = van het begin van het ene tot het begin van het volgende (hart op hart). Een negatieve afstand gaat de andere kant op.')}</p>
          <button
            className="primary"
            disabled={!step.dx && !step.dz}
            onClick={() => {
              store.select(ids);
              repeatSelection(store, count, step.dx, step.dz);
              setRepeat(false);
            }}
          >
            {t('Maak {n} kopieën', { n: count })}
          </button>
        </div>
      )}
    </>
  );
}

function MultiProperties({ objs }: { objs: Obj[] }) {
  const ids = objs.map((o) => o.id);
  return (
    <div className="props">
      <p className="empty">
        <strong>{t('{n} objecten geselecteerd.', { n: objs.length })}</strong>{' '}
        {t('Verplaatsen, Draaien en Schalen werken op allemaal tegelijk. Shift+klik om er een bij te doen of weg te halen.')}
      </p>
      <div className="field">
        <span>{t('Kleur voor allemaal')}</span>
        <div className="colors">
          {COLORS.map((c) => (
            <button
              key={c.value}
              title={t(c.name)}
              className={objs.every((o) => o.color === c.value) ? 'color sel' : 'color'}
              style={{ background: c.value }}
              onClick={() => store.updateMany(ids, (o) => ({ ...o, color: c.value, material: undefined, faces: undefined }))}
            />
          ))}
        </div>
      </div>
      <EditActions objs={objs} />
    </div>
  );
}

/** Andere breedte/diepte, maar het object blijft op zijn middelpunt staan (belangrijk als het gedraaid is). */
function resizeKeepCenter(o: Obj, w: number, d: number): Partial<Obj> {
  const cx = o.x + o.w / 2;
  const cz = o.z + o.d / 2;
  return { w, d, x: cx - w / 2, z: cz - d / 2 };
}

function TextField({ label, value, onCommit }: { label: string; value: string; onCommit: (v: string) => void }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return (
    <label className="field">
      <span>{label}</span>
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => text !== value && onCommit(text.trim())}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
    </label>
  );
}

/** Getalveld; standaard in meters (accepteert ook "350cm"). Ongeldige invoer wordt teruggezet. */
function NumField(props: {
  label: string;
  value: number;
  min?: number;
  unit?: string;
  parse?: (t: string) => number | null;
  format?: (v: number) => string;
  onCommit: (v: number) => void;
}) {
  const parse = props.parse ?? parseLength;
  const format = props.format ?? fmtNum;
  const shown = format(props.value);
  const [text, setText] = useState(shown);
  const cancelled = useRef(false);
  useEffect(() => setText(shown), [shown]);
  const commit = () => {
    const v = cancelled.current ? null : parse(text);
    cancelled.current = false;
    if (v === null || (props.min !== undefined && v < props.min) || Math.abs(v - props.value) < 1e-6) {
      setText(shown);
      return;
    }
    props.onCommit(v);
  };
  return (
    <label className="field">
      <span>{props.label}</span>
      <div className="unit-input">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'Escape') {
              cancelled.current = true;
              e.currentTarget.blur();
            }
          }}
        />
        <em>{props.unit ?? 'm'}</em>
      </div>
    </label>
  );
}
