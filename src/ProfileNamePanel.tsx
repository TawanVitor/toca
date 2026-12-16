import { useState, type FormEvent } from 'react'

type Props = {
  onSave: (displayName: string) => Promise<void>
}

export default function ProfileNamePanel({ onSave }: Props) {
  const [displayName, setDisplayName] = useState('')
  const [busy, setBusy] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = displayName.trim()
    if (!name) return

    setBusy(true)
    setErrorMessage('')
    try {
      await onSave(name)
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Não foi possível salvar seu nome. Tente novamente.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="form-panel" aria-labelledby="profile-name-title">
      <p className="eyebrow">ANTES DE CONTINUAR</p>
      <h2 id="profile-name-title">Como podemos chamar você?</h2>
      <p className="form-description">
        Esse nome aparecerá para os outros moradores da casa.
      </p>
      <form className="auth-form" onSubmit={submit}>
        <label>
          Seu nome
          <input
            type="text"
            autoComplete="name"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            maxLength={50}
            required
          />
        </label>
        {errorMessage && <p className="form-error" role="alert">{errorMessage}</p>}
        <button className="primary-button" type="submit" disabled={busy}>
          {busy ? 'Salvando...' : 'Continuar'}
        </button>
      </form>
    </section>
  )
}
