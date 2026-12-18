import Image from "next/image";
import type { ReactNode } from "react";

export function AuthShell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-forest-deep lg:block">
        <Image src="/images/property/courtyard-1.jpeg" alt="" fill className="object-cover opacity-40" priority sizes="50vw" />
        <div className="absolute inset-0 bg-gradient-to-t from-forest-deep via-forest-deep/40 to-transparent" />
        <div className="absolute bottom-12 left-12 text-ivory">
          <Image src="/images/brand/logo-ivory.png" alt="Ananta Vihara" width={180} height={60} className="h-14 w-auto" />
          <p className="mt-6 font-display text-3xl">Property management</p>
        </div>
      </div>
      <div className="flex items-center justify-center p-8">
        <div className="w-full max-w-sm">
          <Image src="/images/brand/logo-forest.png" alt="Ananta Vihara" width={150} height={50} className="mb-10 h-12 w-auto lg:hidden" />
          <h1 className="mb-8 font-display text-4xl text-forest">{title}</h1>
          {children}
        </div>
      </div>
    </div>
  );
}
