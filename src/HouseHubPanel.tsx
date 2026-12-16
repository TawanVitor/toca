import { useState, type FormEvent } from 'react'
import CreateHousePanel from './CreateHousePanel'

type Props = {
  onCreate: (name: string) => Promise<void>
  onJoin: (code: string) => Promise<void>
  errorMessage: string
  notice: string
  onBack?: () => void
}

type HubView = 'choices' | 'create' | 'join'

function HouseIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />
    </svg>
  )
}

function MemberIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="9" cy="8" r="3.5" />
      <path d="M3 20v-1a6 6 0 0 1 12 0v1M19 8v6m-3-3h6" />
    </svg>
  )
}

export default function HouseHubPanel({
  onCreate,
  onJoin,
  errorMessage,
  notice,
  onBack,
}: Props) {
  const [view, setView] = useState<HubView>('choices')
  const [inviteCode, setInviteCode] = useState('')
  const [joining, setJoining] = useState(false)
  const [joinError, setJoinError] = useState('')

  async function submitInviteCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setJoining(true)
    setJoinError('')
    try {
      await onJoin(inviteCode)
    } catch (error) {
      setJoinError(
        error instanceof Error
          ? error.message
          : 'Não foi possível entrar na casa. Confira o código e tente novamente.',
      )
    } finally {
      setJoining(false)
    }
  }

  if (view === 'create') {
    return (
      <CreateHousePanel
        onCreate={onCreate}
        onCancel={() => setView('choices')}
      />
    )
  }

  if (view === 'join') {
    return (
      <section className="form-panel" aria-labelledby="join-house-title">
        <div className="panel-back-actions">
          <button
            className="hub-back-icon-button"
            type="button"
            onClick={() => setView('choices')}
            aria-label="Voltar às opções"
            title="Voltar às opções"
          >
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M12.5 4.5 7 10l5.5 5.5M7.5 10H17" />
            </svg>
          </button>
          {onBack && (
            <button
              className="hub-back-icon-button"
              type="button"
              onClick={onBack}
              aria-label="Voltar para minhas casas"
              title="Voltar para minhas casas"
            >
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path d="M12.5 4.5 7 10l5.5 5.5M7.5 10H17" />
              </svg>
            </button>
          )}
        </div>
        <p className="eyebrow">JÁ TEM UMA TOCA?</p>
        <h2 id="join-house-title">Entre numa casa existente</h2>
        <p className="form-description">
          Digite o código compartilhado pelo responsável para entrar na casa.
        </p>
        <form className="auth-form" onSubmit={submitInviteCode}>
          <label>
            Código de convite
            <input
              type="text"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              value={inviteCode}
              onChange={(event) => setInviteCode(event.target.value)}
              required
            />
          </label>
          {(joinError || errorMessage) && (
            <p className="form-error" role="alert">{joinError || errorMessage}</p>
          )}
          <button className="primary-button" type="submit" disabled={joining}>
            {joining ? 'Entrando...' : 'Entrar na casa'}
          </button>
        </form>
        {notice && <p className="status-message" role="status">{notice}</p>}
      </section>
    )
  }

  return (
    <section className="form-panel house-hub" aria-labelledby="house-hub-title">
      {onBack && (
        <div className="panel-back-actions">
          <button
            className="hub-back-icon-button"
            type="button"
            onClick={onBack}
            aria-label="Voltar para minhas casas"
            title="Voltar para minhas casas"
          >
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M12.5 4.5 7 10l5.5 5.5M7.5 10H17" />
            </svg>
          </button>
        </div>
      )}
      <p className="eyebrow">SUA TOCA COMEÇA AQUI</p>
      <h2 id="house-hub-title">O que você quer fazer?</h2>
      <p className="form-description">
        Monte sua casa ou entre para uma lista compartilhada.
      </p>
      <nav className="house-hub-options" aria-label="Opções de casa">
        <button
          className="house-hub-option"
          type="button"
          onClick={() => setView('create')}
        >
          <span className="house-hub-icon"><HouseIcon /></span>
          <span className="house-hub-copy">
            <strong>Montar a minha casa</strong>
            <small>Crie uma lista e convide os moradores.</small>
          </span>
          <span className="house-hub-chevron" aria-hidden="true">›</span>
        </button>
        <button
          className="house-hub-option"
          type="button"
          onClick={() => setView('join')}
        >
          <span className="house-hub-icon"><MemberIcon /></span>
          <span className="house-hub-copy">
            <strong>Entrar numa casa que já existe</strong>
            <small>Digite o código de convite do responsável.</small>
          </span>
          <span className="house-hub-chevron" aria-hidden="true">›</span>
        </button>
      </nav>
    </section>
  )
}
