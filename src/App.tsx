import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react'
import type { PluginListenerHandle } from '@capacitor/core'
import { onAuthStateChanged, signOut, type User } from 'firebase/auth'
import './App.css'
import { ActivityBell } from './ActivityBell'
import AuthPanel from './AuthPanel'
import HouseHubPanel from './HouseHubPanel'
import {
  checkAndroidUpdate,
  installAndroidUpdate,
  listenForAndroidUpdateFailure,
  listenForAndroidUpdateReady,
  type AndroidUpdate,
} from './android-app-update'
import {
  isAndroidApp,
  registerAndroidPush,
  unregisterAndroidPush,
} from './android-push'
import {
  addHouseItem,
  addHouseMember,
  createHouse,
  removeHouseMember,
  setHouseItemStatus,
  watchHouseItems,
  watchHouseMembers,
  watchHouseMemberships,
  type HouseholdMember,
  type HouseMembership,
  type ItemStatus,
  type ShoppingItem,
} from './firestore-data'
import { auth, db, isFirebaseConfigured } from './firebase-client'

type Filter = 'todos' | ItemStatus
type Theme = 'light' | 'dark'

const filters: { id: Filter; label: string }[] = [
  { id: 'todos', label: 'Tudo' },
  { id: 'acabou', label: 'Acabou' },
  { id: 'pouco', label: 'Pouco' },
  { id: 'tem', label: 'Em casa' },
]

function CheckIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path d="m5 10 3.2 3.2L15.5 6" />
    </svg>
  )
}

function BagIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 8h14l-1 12H6L5 8Z" />
      <path d="M9 9V6a3 3 0 0 1 6 0v3" />
    </svg>
  )
}

function ThemeIcon({ theme }: { theme: Theme }) {
  return theme === 'dark' ? (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M20.2 15.4A8.5 8.5 0 0 1 8.6 3.8 8.5 8.5 0 1 0 20.2 15.4Z" />
    </svg>
  )
}

function getInitialTheme(): Theme {
  const savedTheme = localStorage.getItem('toca:theme')
  if (savedTheme === 'light' || savedTheme === 'dark') return savedTheme
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : 'Ocorreu um erro inesperado.'
}

function isItemStatus(value: string): value is ItemStatus {
  return value === 'tem' || value === 'pouco' || value === 'acabou'
}

function App() {
  const [theme, setTheme] = useState<Theme>(getInitialTheme)
  const [user, setUser] = useState<User | null>(null)
  const [authLoading, setAuthLoading] = useState(Boolean(auth))
  const [authError, setAuthError] = useState('')
  const [houses, setHouses] = useState<HouseMembership[]>([])
  const [selectedHouseId, setSelectedHouseId] = useState('')
  const selectedHouseIdRef = useRef('')
  const previousItemsRef = useRef<{
    houseId: string
    items: Map<string, ShoppingItem>
  } | null>(null)
  const [housesLoading, setHousesLoading] = useState(false)
  const [housesError, setHousesError] = useState('')
  const [items, setItems] = useState<ShoppingItem[]>([])
  const [itemsLoading, setItemsLoading] = useState(false)
  const [itemsError, setItemsError] = useState('')
  const [members, setMembers] = useState<HouseholdMember[]>([])
  const [membersLoading, setMembersLoading] = useState(false)
  const [membersError, setMembersError] = useState('')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [androidUpdate, setAndroidUpdate] = useState<AndroidUpdate | null>(null)
  const [updateError, setUpdateError] = useState('')
  const [updatingApp, setUpdatingApp] = useState(false)
  const [registeringPush, setRegisteringPush] = useState(false)
  const [pushEnabled, setPushEnabled] = useState(false)
  const [filter, setFilter] = useState<Filter>('todos')
  const [newItemName, setNewItemName] = useState('')
  const [newItemCategory, setNewItemCategory] = useState('Mercearia')
  const [newMemberUid, setNewMemberUid] = useState('')
  const [showHouseHub, setShowHouseHub] = useState(false)

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('toca:theme', theme)
  }, [theme])

  useEffect(() => {
    if (!isAndroidApp()) return

    let active = true
    void checkAndroidUpdate().then(
      (update) => {
        if (active) setAndroidUpdate(update)
      },
      (error: unknown) => {
        if (active) setUpdateError(errorText(error))
      },
    )
    let updateFailureListener: PluginListenerHandle | undefined
    let updateReadyListener: PluginListenerHandle | undefined
    void listenForAndroidUpdateFailure((message) => {
      if (active) {
        setUpdatingApp(false)
        setUpdateError(message)
      }
    }).then((listener) => {
      if (active) updateFailureListener = listener
      else void listener.remove()
    })
    void listenForAndroidUpdateReady(() => {
      if (active) setUpdatingApp(false)
    }).then((listener) => {
      if (active) updateReadyListener = listener
      else void listener.remove()
    })

    return () => {
      active = false
      void updateFailureListener?.remove()
      void updateReadyListener?.remove()
    }
  }, [])

  useEffect(() => {
    if (!auth) return

    return onAuthStateChanged(
      auth,
      (authenticatedUser) => {
        setUser(authenticatedUser)
        setPushEnabled(false)
        setAuthError('')
        setShowHouseHub(false)
        setHouses([])
        setHousesError('')
        setHousesLoading(Boolean(authenticatedUser))
        selectedHouseIdRef.current = ''
        previousItemsRef.current = null
        setSelectedHouseId('')
        setItems([])
        setItemsLoading(false)
        setItemsError('')
        setMembers([])
        setMembersLoading(false)
        setMembersError('')
        setAuthLoading(false)
      },
      (error) => {
        setAuthError(error.message)
        setAuthLoading(false)
      },
    )
  }, [])

  useEffect(() => {
    if (!user || !isAndroidApp()) return

    let active = true
    void registerAndroidPush(user.uid, false).then(
      (enabled) => {
        if (active) setPushEnabled(enabled)
      },
      (error: unknown) => {
        if (active) setActionError(errorText(error))
      },
    )
    return () => {
      active = false
    }
  }, [user])

  useEffect(() => {
    if (!user || !db) return
    return watchHouseMemberships(
      user,
      (nextHouses) => {
        setHouses(nextHouses)
        setHousesError('')
        if (nextHouses.length > 0) setShowHouseHub(false)
        const nextSelectedHouseId = nextHouses.some(
          (house) => house.id === selectedHouseIdRef.current,
        )
          ? selectedHouseIdRef.current
          : nextHouses[0]?.id ?? ''
        if (nextSelectedHouseId !== selectedHouseIdRef.current) {
          selectedHouseIdRef.current = nextSelectedHouseId
          previousItemsRef.current = null
          setSelectedHouseId(nextSelectedHouseId)
          setItems([])
          setMembers([])
          setItemsLoading(Boolean(nextSelectedHouseId))
          setMembersLoading(Boolean(nextSelectedHouseId))
          setItemsError('')
          setMembersError('')
        }
        setHousesLoading(false)
      },
      (error) => {
        setHousesError(error.message)
        setHousesLoading(false)
      },
    )
  }, [user])

  useEffect(() => {
    if (!user || !selectedHouseId || !db) return
    return watchHouseItems(
      selectedHouseId,
      (nextItems) => {
        const previousItems = previousItemsRef.current
        if (previousItems?.houseId === selectedHouseId) {
          const changedItems = nextItems.filter((item) => {
            const previousItem = previousItems.items.get(item.id)
            return previousItem
              && previousItem.status !== item.status
              && item.updatedBy !== user.uid
              && item.status !== 'tem'
          })
          if (changedItems.length > 0) {
            const descriptions = changedItems.map((item) =>
              `${item.name} ${item.status === 'acabou' ? 'acabou' : 'está acabando'}`,
            )
            setNotice(`${descriptions.join('; ')} — atualizado por outro morador.`)
          }
        }
        previousItemsRef.current = {
          houseId: selectedHouseId,
          items: new Map(nextItems.map((item) => [item.id, item])),
        }
        setItems(nextItems)
        setItemsLoading(false)
      },
      (error) => {
        setItemsError(error.message)
        setItemsLoading(false)
      },
    )
  }, [selectedHouseId, user])

  useEffect(() => {
    if (!user || !selectedHouseId || !db) return
    return watchHouseMembers(
      selectedHouseId,
      (nextMembers) => {
        setMembers(nextMembers)
        setMembersLoading(false)
      },
      (error) => {
        setMembersError(error.message)
        setMembersLoading(false)
      },
    )
  }, [selectedHouseId, user])

  const selectedHouse = houses.find((house) => house.id === selectedHouseId)
  const needsShopping = items.filter((item) => item.status !== 'tem')
  const visibleItems = useMemo(
    () => items.filter((item) => filter === 'todos' || item.status === filter),
    [filter, items],
  )
  const groupedItems = visibleItems.reduce<Record<string, ShoppingItem[]>>(
    (groups, item) => {
      const categoryItems = groups[item.category]
      if (categoryItems) {
        categoryItems.push(item)
      } else {
        groups[item.category] = [item]
      }
      return groups
    },
    {},
  )

  async function handleSignOut() {
    if (!auth) return
    setAuthError('')
    try {
      if (user && isAndroidApp()) {
        await unregisterAndroidPush(user.uid)
      }
      await signOut(auth)
    } catch (error) {
      setAuthError(errorText(error))
    }
  }

  async function handleEnablePush() {
    if (!user) return
    setRegisteringPush(true)
    setActionError('')
    try {
      const enabled = await registerAndroidPush(user.uid, true)
      setPushEnabled(enabled)
      setNotice('Notificações ativadas neste aparelho.')
    } catch (error) {
      setActionError(errorText(error))
    } finally {
      setRegisteringPush(false)
    }
  }

  async function handleInstallAndroidUpdate() {
    if (!androidUpdate) return
    setUpdatingApp(true)
    setUpdateError('')
    try {
      const result = await installAndroidUpdate(androidUpdate.downloadUrl)
      if (result.permissionRequired) {
        setNotice(
          'Permita a instalação de apps para o Toca nas configurações e toque em Atualizar novamente.',
        )
        setUpdatingApp(false)
      } else {
        setNotice('Download iniciado. O instalador do Android abrirá ao terminar.')
      }
    } catch (error) {
      setUpdateError(errorText(error))
      setUpdatingApp(false)
    }
  }

  async function handleCreateHouse(name: string) {
    if (!user) throw new Error('Entre na sua conta antes de criar uma casa.')
    await createHouse(name, user)
    setShowHouseHub(false)
  }

  async function handleAddItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = newItemName.trim()
    if (!name || !user || !selectedHouseId) return

    setActionError('')
    setNotice('')
    try {
      await addHouseItem(
        selectedHouseId,
        name,
        newItemCategory,
        user.uid,
      )
      setNewItemName('')
    } catch (error) {
      setActionError(errorText(error))
    }
  }

  async function updateStatus(itemId: string, status: ItemStatus) {
    if (!user || !selectedHouseId) return

    setActionError('')
    setNotice('')
    try {
      await setHouseItemStatus(
        selectedHouseId,
        itemId,
        status,
        user.uid,
        user.displayName || user.email || 'Morador',
      )
    } catch (error) {
      setActionError(errorText(error))
    }
  }

  async function handleAddMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const uid = newMemberUid.trim()
    if (!uid || !selectedHouseId) return

    setActionError('')
    setNotice('')
    try {
      await addHouseMember(selectedHouseId, uid)
      setNewMemberUid('')
      setNotice('Morador adicionado. A casa já deve aparecer na conta dele.')
    } catch (error) {
      setActionError(errorText(error))
    }
  }

  async function handleRemoveMember(memberUid: string) {
    if (
      !selectedHouseId
      || !window.confirm('Remover este morador da casa?')
    ) {
      return
    }

    setActionError('')
    setNotice('')
    try {
      await removeHouseMember(selectedHouseId, memberUid)
      setNotice('Morador removido da casa.')
    } catch (error) {
      setActionError(errorText(error))
    }
  }

  async function copyMyUid() {
    if (!user) return
    setActionError('')
    setNotice('')
    try {
      await navigator.clipboard.writeText(user.uid)
      setNotice('Seu ID foi copiado.')
    } catch (error) {
      setActionError(errorText(error))
    }
  }

  function shareList() {
    const text = [
      `Lista de compras — ${selectedHouse?.name ?? 'minha casa'}:`,
      ...needsShopping.map((item) => `- ${item.name} (${item.status})`),
    ].join('\n')
    window.open(
      `https://wa.me/?text=${encodeURIComponent(text)}`,
      '_blank',
      'noopener,noreferrer',
    )
  }

  function openActivityItem(itemId: string) {
    setShowHouseHub(false)
    setFilter('todos')
    requestAnimationFrame(() => {
      document
        .getElementById(`house-item-${itemId}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
  }

  return (
    <main className={user ? 'app-shell' : 'app-shell auth-shell'}>
      <header className="topbar">
        <div className="brand">
          <img className="brand-logo" src="/toca-main.png" alt="" />
          <div>
            <p className="eyebrow">A LISTA DA CASA</p>
            <h1>Toca</h1>
          </div>
        </div>
        <div className="header-actions">
          {user && houses.length > 0 && (
            <select
              className="house-switcher"
              value={selectedHouseId}
              onChange={(event) => {
                const nextHouseId = event.target.value
                setShowHouseHub(false)
                selectedHouseIdRef.current = nextHouseId
                setSelectedHouseId(nextHouseId)
                setItems([])
                setMembers([])
                setItemsLoading(true)
                setMembersLoading(true)
                setItemsError('')
                setMembersError('')
              }}
              aria-label="Selecionar casa"
            >
              {houses.map((house) => (
                <option key={house.id} value={house.id}>{house.name}</option>
              ))}
            </select>
          )}
          {user && selectedHouseId && (
            <ActivityBell
              key={`${selectedHouseId}:${user.uid}`}
              houseId={selectedHouseId}
              uid={user.uid}
              onOpenItem={openActivityItem}
            />
          )}
          {user && (
            <button
              className="sign-out-button"
              type="button"
              onClick={handleSignOut}
            >
              Sair
            </button>
          )}
          <button
            className="theme-toggle"
            type="button"
            onClick={() => setTheme((current) => current === 'dark' ? 'light' : 'dark')}
            aria-label={theme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}
            title={theme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}
            aria-pressed={theme === 'dark'}
          >
            <ThemeIcon theme={theme} />
          </button>
        </div>
      </header>

      {user && isAndroidApp() && !pushEnabled && (
        <aside className="android-notification-banner">
          <span>Ative os avisos para receber notificações sobre os itens da casa.</span>
          <button
            className="sign-out-button"
            type="button"
            onClick={() => void handleEnablePush()}
            disabled={registeringPush}
          >
            {registeringPush ? 'Ativando...' : 'Ativar avisos'}
          </button>
        </aside>
      )}
      {androidUpdate && (
        <aside className="app-update-banner" aria-live="polite">
          <span>
            Toca {androidUpdate.versionName} está disponível.
            {androidUpdate.releaseNotes ? ` ${androidUpdate.releaseNotes}` : ''}
          </span>
          <button
            className="sign-out-button"
            type="button"
            onClick={() => void handleInstallAndroidUpdate()}
            disabled={updatingApp}
          >
            {updatingApp ? 'Baixando...' : 'Atualizar'}
          </button>
        </aside>
      )}
      {updateError && <p className="form-error" role="alert">{updateError}</p>}

      {!isFirebaseConfigured ? (
        <section className="form-panel">
          <h2>Firebase ainda não configurado</h2>
          <p className="form-description">
            Preencha as credenciais do app Web no arquivo <code>.env</code>.
          </p>
        </section>
      ) : authLoading ? (
        <p className="loading-message">Conferindo sua conta...</p>
      ) : authError ? (
        <p className="form-error" role="alert">{authError}</p>
      ) : !user ? (
        <AuthPanel />
      ) : housesLoading ? (
        <p className="loading-message">Carregando suas casas...</p>
      ) : housesError ? (
        <p className="form-error" role="alert">
          Não foi possível carregar suas casas: {housesError}
        </p>
      ) : houses.length === 0 || showHouseHub ? (
        <HouseHubPanel
          uid={user.uid}
          onCopyUid={() => void copyMyUid()}
          onCreate={handleCreateHouse}
          errorMessage={actionError}
          notice={notice}
          onBack={houses.length > 0 ? () => setShowHouseHub(false) : undefined}
        />
      ) : selectedHouse ? (
        <>
              <section className="shopping-card" aria-labelledby="shopping-title">
                <div className="card-topline">
                  <p>NA PRÓXIMA COMPRA TRAZER</p>
                  <span className="bag-icon"><BagIcon /></span>
                </div>
                <div className="shopping-summary">
                  <h2 id="shopping-title">
                    <strong>{needsShopping.length}</strong>{' '}
                    {needsShopping.length === 1 ? 'item' : 'itens'}
                  </h2>
                  <span className="summary-caption">
                    {needsShopping.length
                      ? 'A toca está quase abastecida'
                      : 'Tudo em ordem por aqui'}
                  </span>
                </div>

                {needsShopping.length > 0 && (
                  <ul className="shopping-preview">
                    {needsShopping.slice(0, 3).map((item) => (
                      <li key={item.id}>
                        <span className="item-dot" />
                        <span className="preview-name">
                          <strong>{item.name}</strong>
                          <small>
                            {item.status === 'pouco' ? 'tem pouco' : 'acabou'}
                          </small>
                        </span>
                        <button
                          className="bought-button"
                          type="button"
                          onClick={() => void updateStatus(item.id, 'tem')}
                          aria-label={`Marcar ${item.name} como comprado`}
                          title="Marcar como comprado"
                        >
                          <CheckIcon />
                        </button>
                      </li>
                    ))}
                    {needsShopping.length > 3 && (
                      <li className="more-items">
                        + {needsShopping.length - 3}{' '}
                        {needsShopping.length - 3 === 1 ? 'item' : 'itens'} na lista
                      </li>
                    )}
                  </ul>
                )}

                <button
                  className="share-button"
                  type="button"
                  onClick={shareList}
                  disabled={needsShopping.length === 0}
                >
                  <span aria-hidden="true">↗</span>
                  Mandar lista no WhatsApp
                </button>
              </section>

              <section className="house-tools" aria-label="Moradores e notificações">
                <details className="member-management">
                  <summary>Moradores ({members.length})</summary>
                  {membersLoading ? (
                    <p className="form-description">Carregando moradores...</p>
                  ) : membersError ? (
                    <p className="form-error" role="alert">{membersError}</p>
                  ) : (
                    <>
                      <p className="member-help">
                        Seu ID para compartilhar: <code>{user.uid}</code>
                      </p>
                      <button
                        className="text-button"
                        type="button"
                        onClick={() => void copyMyUid()}
                      >
                        Copiar meu ID
                      </button>
                      {selectedHouse.role === 'owner' && (
                        <form className="member-form" onSubmit={handleAddMember}>
                          <label htmlFor="member-uid">
                            Adicionar morador pelo ID da conta
                          </label>
                          <div>
                            <input
                              id="member-uid"
                              value={newMemberUid}
                              onChange={(event) => setNewMemberUid(event.target.value)}
                              placeholder="Cole o ID Firebase do morador"
                              required
                            />
                            <button className="text-button" type="submit">
                              Adicionar
                            </button>
                          </div>
                          <small>
                            A outra pessoa precisa criar a conta e enviar o ID dela.
                          </small>
                        </form>
                      )}
                      <ul className="member-list">
                        {members.map((member) => (
                          <li key={member.uid}>
                            <span>
                              {member.uid === user.uid ? 'Você' : member.uid}
                              <small>{member.role === 'owner' ? 'Responsável' : 'Morador'}</small>
                            </span>
                            {selectedHouse.role === 'owner'
                              && member.role !== 'owner'
                              && (
                                <button
                                  className="text-button danger-button"
                                  type="button"
                                  onClick={() => void handleRemoveMember(member.uid)}
                                >
                                  Remover
                                </button>
                              )}
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </details>
                <p className="form-description">
                  Avisos de mudanças aparecem aqui enquanto o app estiver aberto.
                </p>
              </section>

              {actionError && <p className="form-error" role="alert">{actionError}</p>}
              {notice && <p className="status-message" role="status">{notice}</p>}
              {itemsError && (
                <p className="form-error" role="alert">
                  Não foi possível carregar os itens: {itemsError}
                </p>
              )}
              {itemsLoading ? (
                <p className="loading-message">Carregando a lista...</p>
              ) : (
                <section className="inventory" aria-label="Itens da casa">
                  <nav className="filters" aria-label="Filtrar itens">
                    {filters.map((option) => (
                      <button
                        key={option.id}
                        className={filter === option.id ? 'filter active' : 'filter'}
                        type="button"
                        onClick={() => setFilter(option.id)}
                        aria-pressed={filter === option.id}
                      >
                        {option.label}
                        {option.id !== 'todos' && (
                          <span className="filter-count">
                            {items.filter((item) => item.status === option.id).length}
                          </span>
                        )}
                      </button>
                    ))}
                  </nav>

                  {Object.keys(groupedItems).length > 0 ? (
                    Object.entries(groupedItems).map(([category, categoryItems]) => (
                      <section className="category" key={category}>
                        <h2 className="category-title">
                          {category}
                          <span>{categoryItems.length}</span>
                        </h2>
                        <ul className="item-list">
                          {categoryItems.map((item) => (
                            <li
                              className="item-row"
                              id={`house-item-${item.id}`}
                              key={item.id}
                            >
                              <span className="item-name">{item.name}</span>
                              <div className="item-controls">
                                <select
                                  className={`status-select status-${item.status}`}
                                  value={item.status}
                                  onChange={(event) => {
                                    if (isItemStatus(event.target.value)) {
                                      void updateStatus(item.id, event.target.value)
                                    }
                                  }}
                                  aria-label={`Status de ${item.name}`}
                                >
                                  <option value="tem">tem</option>
                                  <option value="pouco">pouco</option>
                                  <option value="acabou">acabou</option>
                                </select>
                                {item.status !== 'tem' && (
                                  <button
                                    className="row-bought"
                                    type="button"
                                    onClick={() => void updateStatus(item.id, 'tem')}
                                    aria-label={`Marcar ${item.name} como comprado`}
                                    title="Marcar como comprado"
                                  >
                                    <CheckIcon />
                                  </button>
                                )}
                              </div>
                            </li>
                          ))}
                        </ul>
                      </section>
                    ))
                  ) : (
                    <p className="empty-state">
                      {items.length === 0
                        ? 'Adicione o primeiro item da casa.'
                        : 'Nenhum item neste filtro.'}
                    </p>
                  )}

                  <form className="new-item-form" onSubmit={handleAddItem}>
                    <label className="sr-only" htmlFor="new-item">
                      Adicionar item
                    </label>
                    <label className="sr-only" htmlFor="new-item-category">
                      Categoria do item
                    </label>
                    <select
                      id="new-item-category"
                      className="category-select"
                      value={newItemCategory}
                      onChange={(event) => setNewItemCategory(event.target.value)}
                    >
                      <option>Mercearia</option>
                      <option>Limpeza</option>
                      <option>Higiene</option>
                    </select>
                    <input
                      id="new-item"
                      value={newItemName}
                      onChange={(event) => setNewItemName(event.target.value)}
                      placeholder="Novo item (ex: amaciante)"
                      maxLength={80}
                    />
                    <button type="submit" aria-label="Adicionar item">
                      <span aria-hidden="true">+</span>
                    </button>
                  </form>
                </section>
              )}

              <button
                className="text-button create-house-button"
                type="button"
                onClick={() => setShowHouseHub(true)}
              >
                Adicionar ou entrar em outra casa
              </button>
        </>
      ) : (
        <p className="loading-message">Selecionando uma casa...</p>
      )}

      <footer className="footer-note">
        <span>Um lar bem cuidado começa pelas pequenas coisas.</span>
      </footer>
    </main>
  )
}

export default App
