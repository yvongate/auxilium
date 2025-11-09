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
  const [error, setError] = useState("")
  const router = useRouter()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setError("")

    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8002"
      const response = await fetch(`${apiUrl}/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email,
          password,
        }),
      })

      if (response.ok) {
        const data = await response.json()
        // Stocker toutes les informations du pompier
        localStorage.setItem("firefighter_token", data.access_token)
        localStorage.setItem("firefighter_id", data.firefighter_id.toString())
        localStorage.setItem("firefighter_name", data.firefighter_name)
        localStorage.setItem("firefighter_rank", data.firefighter_rank)
        localStorage.setItem("firefighter_station", data.firefighter_station)
        // Rediriger vers le dashboard
        router.push("/dashboard")
      } else {
        const errorData = await response.json()
        setError(errorData.detail || "Erreur de connexion")
      }
    } catch (error) {
      setError("Erreur de connexion au serveur")
      console.error("Login error:", error)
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
          />
        </Field>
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
            {isLoading ? "Connexion..." : "Se connecter"}
          </Button>
        </Field>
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
