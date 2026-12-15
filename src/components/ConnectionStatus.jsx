export function ConnectionStatus({ connected }) {
  let label = "Conectando...";
  if (connected === true) label = "Online";
  if (connected === false) label = "Sem conexão";

  return (
    <span role="status" aria-live="polite">
      {label}
    </span>
  );
}
