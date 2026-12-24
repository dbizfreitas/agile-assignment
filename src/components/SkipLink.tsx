/** Link de pular, visível só com foco. Não mexe na URL, que guarda os filtros. */
export function SkipLink({
  href,
  onSkip,
  className = "",
  children,
}: {
  href: string;
  onSkip: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <a
      href={href}
      onClick={(e) => {
        e.preventDefault();
        onSkip();
      }}
      className={`sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground ${className}`}
    >
      {children}
    </a>
  );
}
