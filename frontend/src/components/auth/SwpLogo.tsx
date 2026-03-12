/** Logo from public folder (for login/signup). */
export function SwpLogo() {
  return (
    <div className="mx-auto flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border-default bg-elevated">
      <img
        src="/mvplogo.jpg"
        alt="Logo"
        className="h-full w-full object-cover"
      />
    </div>
  );
}
