/** Sample website shown in demo mode, where live sites cannot load. */
export function MockSite({ name }: { name: string }) {
  return (
    <div className="@container h-full overflow-y-auto bg-white text-[#1d1d1f]">
      <div className="flex items-center justify-between border-b border-[#eee] px-6 py-4">
        <span className="font-display text-lg font-semibold">{name}</span>
        <span className="hidden gap-5 text-sm text-[#555] @2xl:flex">
          <span>Services</span>
          <span>About</span>
          <span>Reviews</span>
          <span>Contact</span>
        </span>
      </div>
      <div className="bg-[linear-gradient(135deg,#0f3d3e,#1f6f6b)] px-6 py-16 text-white @2xl:px-12 @2xl:py-24">
        <p className="text-sm tracking-wide uppercase opacity-80">Locally owned since 2009</p>
        <h1 className="mt-3 max-w-xl font-display text-4xl leading-tight font-semibold @2xl:text-5xl">Feel better. Recover faster.</h1>
        <p className="mt-4 max-w-md text-base opacity-90">Book a session online in under a minute and get your first visit at half price.</p>
        <span className="mt-8 inline-block rounded-full bg-[#ffd166] px-6 py-3 text-sm font-semibold text-[#1d1d1f]">Book your visit</span>
      </div>
      <div className="grid gap-4 px-6 py-12 @2xl:grid-cols-3 @2xl:px-12">
        {['Whole body', 'Localized', 'Compression'].map((t) => (
          <div key={t} className="rounded-xl border border-[#eee] p-5">
            <div className="mb-3 h-24 rounded-lg bg-[#e9f2f1]" />
            <h3 className="font-semibold">{t}</h3>
            <p className="mt-1 text-sm text-[#666]">Short sessions with a trained specialist.</p>
          </div>
        ))}
      </div>
      <p className="px-6 pb-10 text-center text-xs text-[#999]">Sample website for the demo</p>
    </div>
  )
}
