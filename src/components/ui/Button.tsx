import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'solid' | 'ghost' }

export function Button({ variant = 'solid', className, ...rest }: ButtonProps) {
  const classes = [variant === 'ghost' ? 'ghost' : '', className].filter(Boolean).join(' ')
  return <button {...rest} className={classes || undefined} />
}

type LinkButtonProps = AnchorHTMLAttributes<HTMLAnchorElement> & { children: ReactNode }

export function LinkButton({ href, children, ...rest }: LinkButtonProps) {
  return (
    <a className="btn" href={href} target="_blank" rel="noopener noreferrer" {...rest}>
      {children}
    </a>
  )
}
