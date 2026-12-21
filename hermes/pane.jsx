import { host, useValue } from '@hermes/plugin-sdk';
import { useEffect, useRef, useState } from 'react';
import { Grid } from '../src/renderer/components/Grid';
import css from '../src/renderer/grid.css';
export default {
  id: 'tabellen',
  name: 'O-Pi Tabellen',
  register(ctx) {
    function Sheet({ session }) {
      const [data, setData] = useState({});
      const [selection, select] = useState(null);
      const pane = useRef(null);
      const request = useRef(0);
      async function load(sheet) {
        const seq = ++request.current;
        const query = '/view?session=' + encodeURIComponent(session);
        const result = await ctx
          .rest(sheet ? query + '&sheet=' + encodeURIComponent(sheet) : query)
          .catch(() => ({ error: 'Die Tabelle ist gerade nicht verfügbar.' }));
        if (seq === request.current) {
          select(null);
          setData(result);
        }
      }
      useEffect(() => {
        if (session) load();
        const stop = ctx.onEvent('plugin.tabellen.show', ({ payload }) => {
          if (!session || session !== payload.session) return;
          if (pane.current && !pane.current.checkVisibility()) ctx.runAction('view.toggleRightSidebar');
          load();
        });
        // Excel and other programs save without telling Hermes, so look for a new file every two seconds.
        let stamp;
        const watch = setInterval(async () => {
          if (document.hidden || !pane.current?.checkVisibility()) return;
          const next = await ctx.rest('/stamp?session=' + encodeURIComponent(session)).catch(() => ({}));
          if (stamp !== undefined && next.stamp !== stamp) load();
          stamp = next.stamp;
        }, 2000);
        return () => {
          ++request.current;
          clearInterval(watch);
          stop();
        };
      }, [session]);
      const view = data.view;
      return (
        <section ref={pane} className="opi-sheet">
          <style>{`.opi-sheet{display:flex;flex-direction:column;height:100%;background:white;color:#15181d;font:19px/1.4 system-ui;--text:#15181d;--background-soft:#edf2f6;--text-soft:#304859;--border:#c9ced6;--accent:#0b57c2;--accent-soft:#dfeafb;--highlight:#c68300;--recording:#b3191f;}
 .opi-sheet header{padding:14px 16px;overflow-wrap:anywhere;border-bottom:1px solid #c9ced6}
 .opi-sheet p{padding:16px}
 .opi-tabs{display:flex;flex-wrap:wrap;gap:6px;padding:8px 10px;border-top:1px solid #c9ced6}
 .opi-tabs button{min-height:44px;padding:0 18px;border:1px solid #c9ced6;border-radius:999px;background:white;color:#15181d;font:inherit;cursor:pointer}
 .opi-tabs button[aria-current]{background:#dfeafb;border-color:#0b57c2;font-weight:600}
 @scope (.opi-sheet) {${css}}`}</style>
          {view ? (
            <>
              <header>
                <strong>{view.fileName}</strong>
                <br />
                {view.sheet.name} {view.highlight && ' · ' + view.highlight}
              </header>
              <Grid
                sheet={view.sheet}
                zoom={1.15}
                highlight={view.highlight}
                selection={selection}
                onSelect={select}
              />
              {view.sheet.isCut && <p>Nur ein Teil der Tabelle ist sichtbar.</p>}
              {view.sheetNames?.length > 1 && (
                <nav className="opi-tabs" aria-label="Blätter">
                  {view.sheetNames.map((name) => (
                    <button
                      key={name}
                      aria-current={name === view.sheet.name || undefined}
                      onClick={() => load(name)}
                    >
                      {name}
                    </button>
                  ))}
                </nav>
              )}
            </>
          ) : (
            <p>{data.error || 'Welche Tabelle möchten Sie sehen?'}</p>
          )}
        </section>
      );
    }
    function Pane() {
      const session = useValue(host.state.focusedStoredSessionId);
      return <Sheet key={session} session={session} />;
    }
    ctx.register({
      id: 'folge',
      area: 'panes',
      title: 'Tabelle',
      data: { placement: 'right', dock: { pane: 'workspace', pos: 'right' }, width: '440px' },
      render: () => <Pane />,
    });
  },
};
