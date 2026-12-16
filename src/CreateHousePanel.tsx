import { useState, type FormEvent } from 'react'

type Props = {
  onCreate: (name: string) => Promise<void>
  onCancel: () => void
}

export default function CreateHousePanel({ onCreate, onCancel }: Props) {
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const houseName = name.trim()
    if (!houseName) return

    setBusy(true)
    setErrorMessage('')
    try {
      await onCreate(houseName)
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Não foi possível criar a casa. Tente novamente.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="form-panel" aria-labelledby="create-house-title">
      <div className="panel-back-actions">
        <button
          className="hub-back-icon-button"
          type="button"
          onClick={onCancel}
          aria-label="Voltar às opções"
          title="Voltar às opções"
        >
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M12.5 4.5 7 10l5.5 5.5M7.5 10H17" />
          </svg>
        </button>
      </div>
      <p className="eyebrow">PRIMEIRO, O LAR</p>
      <h2 id="create-house-title">Crie sua casa</h2>
      <p className="form-description">
        Sua conta será a responsável por convidar os outros moradores.
      </p>
      <form className="auth-form" onSubmit={submit}>
        <label>
          Nome da casa
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={60}
            placeholder="Ex.: Casa da Toca"
            required
          />
        </label>
        {errorMessage && <p className="form-error" role="alert">{errorMessage}</p>}
        <button className="primary-button" type="submit" disabled={busy}>
          {busy ? 'Criando...' : 'Criar casa'}
        </button>
      </form>
    </section>
  )
}
