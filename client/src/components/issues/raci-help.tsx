interface Props {
  includeOwnerNote?: boolean;
}

export function RaciHelpTooltipContent({ includeOwnerNote = false }: Props) {
  return (
    <div className="text-xs space-y-1.5 leading-snug">
      <p className="font-semibold text-sm mb-1">RACI roles</p>
      <p>
        <span className="font-semibold">Responsible</span> — Does the work to
        complete the task.
      </p>
      <p>
        <span className="font-semibold">Accountable</span> — Owns the outcome;
        the single person ultimately answerable.
        {includeOwnerNote ? " The goal owner is always Accountable." : ""}
      </p>
      <p>
        <span className="font-semibold">Consulted</span> — Provides input
        before decisions or work is finalized (two-way communication).
      </p>
      <p>
        <span className="font-semibold">Informed</span> — Kept up to date on
        progress or decisions (one-way communication).
      </p>
    </div>
  );
}
