import { X } from 'lucide-react';

interface Props {
  text: string;
  action?: string;
  onAction?: () => void;
  onClose?: () => void;
}

export function Notice({ text, action, onAction, onClose }: Props) {
  return (
    <div className="notice" role="alert">
      <span>{text}</span>
      {action && (
        <button className="button" onClick={onAction}>
          {action}
        </button>
      )}
      {onClose && (
        <button className="icon-button" onClick={onClose} aria-label="Hinweis schließen">
          <X />
        </button>
      )}
    </div>
  );
}
