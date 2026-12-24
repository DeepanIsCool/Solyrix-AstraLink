import { useId, type InputHTMLAttributes } from 'react'

export function Field({
  label,
  problem,
  hint,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; problem?: string | null; hint?: string }) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-small text-quiet">
        {label}
      </label>
      <input
        id={id}
        autoComplete="off"
        spellCheck={false}
        aria-invalid={problem ? true : undefined}
        aria-describedby={problem || hint ? `${id}-note` : undefined}
        className="min-h-11 w-full border border-control bg-white px-3 aria-[invalid]:border-2 aria-[invalid]:border-cancel"
        {...props}
      />
      {(problem || hint) && (
        <p
          key={problem ? 'problem' : 'hint'}
          id={`${id}-note`}
          role={problem ? 'alert' : undefined}
          className={`mt-1 text-small ${problem ? 'text-cancel' : 'text-quiet'}`}
        >
          {problem ?? hint}
        </p>
      )}
    </div>
  )
}
