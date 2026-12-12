import { ExternalLink } from 'lucide-react';
import { useState, type FormEvent } from 'react';

const KEY_PAGE = 'https://aistudio.google.com/apikey';

/** For whoever sets up the computer: O-Pi needs a key from Google once. */
export function KeySetup({ hasKey = false }: { hasKey?: boolean }) {
  const [key, setKey] = useState('');
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [isChecking, setIsChecking] = useState(false);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setIsChecking(true);
    setStatus(null);
    const result = await window.oPi.saveKey(key);
    setIsChecking(false);
    setStatus(
      result.ok ? { ok: true, text: 'Der Schlüssel funktioniert.' } : { ok: false, text: result.message },
    );
    if (result.ok) setKey('');
  };

  return (
    <form className="key-setup" onSubmit={(event) => void save(event)}>
      <h2>Schlüssel von Google</h2>
      <p>
        {hasKey
          ? 'Ein Schlüssel ist gespeichert. Hier können Sie ihn durch einen anderen ersetzen.'
          : 'O-Pi denkt, hört und spricht mit Gemini von Google. Dafür braucht es einmal einen Schlüssel.'}
      </p>
      <button type="button" className="quiet-button" onClick={() => void window.oPi.openLink(KEY_PAGE)}>
        <ExternalLink /> Schlüssel bei Google holen
      </button>
      <div className="field-row">
        <input
          type="password"
          value={key}
          onChange={(event) => setKey(event.target.value)}
          aria-label="Schlüssel"
          placeholder="Schlüssel hier einfügen"
          autoComplete="off"
        />
        <button className="button primary" disabled={!key.trim() || isChecking}>
          {isChecking ? 'Wird geprüft …' : 'Speichern'}
        </button>
      </div>
      {status && (
        <p role="status" data-ok={status.ok} className="key-status">
          {status.text}
        </p>
      )}
    </form>
  );
}
