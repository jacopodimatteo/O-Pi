interface ActionToastProps {
  message: string | null;
}

export function ActionToast({ message }: ActionToastProps) {
  if (!message) return null;
  return (
    <div className="opi-toast" role="status" aria-live="assertive">
      {message}
    </div>
  );
}
