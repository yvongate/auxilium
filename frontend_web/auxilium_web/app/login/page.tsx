import { Shield } from "lucide-react"
import Image from "next/image"

import { LoginForm } from "@/components/login-form"

export default function LoginPage() {
  return (
    <div className="grid min-h-svh lg:grid-cols-2">
      <div className="flex flex-col gap-4 p-6 md:p-10">
        <div className="flex justify-center gap-2 md:justify-start">
          <a href="#" className="flex items-center gap-2 font-medium">
            <div className="bg-red-600 text-white flex size-8 items-center justify-center rounded-md">
              <Shield className="size-5" />
            </div>
            <span className="text-xl font-bold text-red-600">Auxilium</span>
          </a>
        </div>
        <div className="flex flex-1 items-center justify-center">
          <div className="w-full max-w-sm">
            <div className="text-center mb-8">
              <h1 className="text-3xl font-bold text-gray-900 mb-2">
                Dashboard Pompiers
              </h1>
              <p className="text-gray-600">
                Connectez-vous pour accéder aux signalements d'urgence
              </p>
            </div>
            <LoginForm />
          </div>
        </div>
      </div>
      <div className="bg-muted relative hidden lg:block">
        <Image
          src="/sapeurs_pompier_login.jpg"
          alt="Sapeurs Pompiers"
          fill
          className="object-cover"
          priority
        />
        <div className="absolute inset-0 bg-black/20" />
        <div className="absolute bottom-8 left-8 text-white">
          <h2 className="text-2xl font-bold mb-2">Service d'Urgence</h2>
          <p className="text-lg opacity-90">
            Intervention rapide et efficace pour sauver des vies
          </p>
        </div>
      </div>
    </div>
  )
}
