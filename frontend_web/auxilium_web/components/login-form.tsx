"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
  Field,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"

export function LoginForm({
  className,
  ...props
}: React.ComponentProps<"form">) {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [loadingMessage, setLoadingMessage] = useState("")
  const [error, setError] = useState("")
  const router = useRouter()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setError("")
    setLoadingMessage("Connexion au serveur...")

    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8002"

      // Timeout si le serveur ne répond pas après 60s
      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), 60000)

      setLoadingMessage("Vérification des identifiants...")

      const response = await fetch(`${apiUrl}/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email,
          password,
        }),
        signal: controller.signal,
      })

      clearTimeout(timeoutId)

      if (response.ok) {
        const data = await response.json()

        setLoadingMessage("Chargement du dashboard...")

        // Stocker toutes les informations du pompier
        localStorage.setItem("firefighter_token", data.access_token)
        localStorage.setItem("firefighter_id", data.firefighter_id.toString())
        localStorage.setItem("firefighter_name", data.firefighter_name)
        localStorage.setItem("firefighter_rank", data.firefighter_rank)
        localStorage.setItem("firefighter_station", data.firefighter_station)

        // Rediriger vers le dashboard (replace = pas de retour arrière)
        router.replace("/dashboard")
      } else {
        const errorData = await response.json()
        setError(errorData.detail || "Erreur de connexion")
        setLoadingMessage("")
      }
    } catch (error: any) {
      if (error.name === 'AbortError') {
        setError("Le serveur met trop de temps à répondre. Veuillez réessayer.")
      } else {
        setError("Erreur de connexion au serveur")
      }
      console.error("Login error:", error)
      setLoadingMessage("")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <form className={cn("flex flex-col gap-6", className)} onSubmit={handleSubmit} {...props}>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="email">Email professionnel</FieldLabel>
          <Input
            id="email"
            type="email"
            placeholder="pompier@casern.fr"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            disabled={isLoading}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="password">Mot de passe</FieldLabel>
          <Input
            id="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            disabled={isLoading}
          />
        </Field>

        {/* Message de chargement détaillé */}
        {loadingMessage && (
          <div className="text-blue-600 text-sm text-center bg-blue-50 p-3 rounded-md flex items-center justify-center gap-2">
            <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-600"></div>
            <span>{loadingMessage}</span>
          </div>
        )}

        {/* Message d'erreur */}
        {error && (
          <div className="text-red-600 text-sm text-center bg-red-50 p-3 rounded-md">
            {error}
          </div>
        )}

        <Field>
          <Button
            type="submit"
            className="w-full bg-red-600 hover:bg-red-700"
            disabled={isLoading}
          >
            {isLoading ? "Connexion en cours..." : "Se connecter"}
          </Button>
        </Field>

        {/* Info cold start */}
        {isLoading && (
          <div className="text-xs text-gray-500 text-center">
            <p>⏱️ Première connexion de la journée ? Cela peut prendre 30-60s</p>
            <p className="mt-1">(Le serveur se met en veille après 15min d'inactivité)</p>
          </div>
        )}

        <div className="text-center text-sm text-gray-600">
          <p>Accès réservé aux sapeurs-pompiers</p>
          <p className="mt-1">
            Problème de connexion ?{" "}
            <a href="#" className="text-red-600 hover:underline">
              Contacter l'administrateur
            </a>
          </p>
        </div>
      </FieldGroup>
    </form>
  )
}
