import { useCallback, useEffect, useMemo, useState } from 'react'
import { FiArrowDownLeft, FiArrowUpRight, FiRefreshCw, FiSearch, FiShield, FiUsers } from 'react-icons/fi'
import { adjustAdminUserBalance, fetchAdminUser, fetchAdminUsers } from '../../../api/adminUserApi'
import { formatCurrencyAmount } from '../../../utils/currency'
import styles from './AdminUsers.module.css'

const PAGE_SIZE = 50

function initials(name, email) {
  const source = String(name || email || 'U').trim()
  return source.split(/[\s@._-]+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('')
}

function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

export default function AdminUsers() {
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [users, setUsers] = useState([])
  const [pagination, setPagination] = useState({ page: 1, limit: PAGE_SIZE, total: 0 })
  const [selectedUserId, setSelectedUserId] = useState(null)
  const [selectedUser, setSelectedUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [detailLoading, setDetailLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [direction, setDirection] = useState('credit')
  const [currencyId, setCurrencyId] = useState('')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')

  const loadUsers = useCallback(async (nextSearch, nextPage) => {
    setLoading(true)
    try {
      const result = await fetchAdminUsers({ search: nextSearch, page: nextPage, limit: PAGE_SIZE })
      setUsers(result.users || [])
      setPagination(result.pagination || { page: nextPage, limit: PAGE_SIZE, total: 0 })
      setSelectedUserId((current) => {
        if (result.users?.some((user) => Number(user.id) === Number(current))) return current
        return result.users?.[0]?.id ?? null
      })
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load user accounts.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1)
      loadUsers(search, 1)
    }, 220)
    return () => clearTimeout(timer)
  }, [loadUsers, search])

  useEffect(() => {
    if (page !== 1) loadUsers(search, page)
  }, [loadUsers, page, search])

  useEffect(() => {
    if (!selectedUserId) {
      setSelectedUser(null)
      return
    }
    let active = true
    setDetailLoading(true)
    fetchAdminUser(selectedUserId)
      .then((user) => {
        if (!active) return
        setSelectedUser(user)
        setCurrencyId((current) => current || String(user.wallets?.[0]?.currency_id || ''))
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Could not load account details.')
      })
      .finally(() => {
        if (active) setDetailLoading(false)
      })
    return () => { active = false }
  }, [selectedUserId])

  const selectedWallet = useMemo(
    () => selectedUser?.wallets?.find((wallet) => String(wallet.currency_id) === String(currencyId)) || null,
    [currencyId, selectedUser],
  )
  const maxPage = Math.max(1, Math.ceil(pagination.total / PAGE_SIZE))
  const startIndex = pagination.total ? (page - 1) * PAGE_SIZE + 1 : 0
  const endIndex = Math.min(page * PAGE_SIZE, pagination.total)

  const handleAdjust = async (event) => {
    event.preventDefault()
    if (!selectedUser || selectedUser.role !== 'user') return
    if (direction === 'debit') {
      const confirmed = window.confirm(`Debit ${amount} ${selectedWallet?.currency_code || ''} from ${selectedUser.name || selectedUser.email}?`)
      if (!confirmed) return
    }
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await adjustAdminUserBalance(selectedUser.id, { currency_id: Number(currencyId), direction, amount, note })
      const [updatedUser] = await Promise.all([
        fetchAdminUser(selectedUser.id),
        loadUsers(search, page),
      ])
      setSelectedUser(updatedUser)
      setNotice(`Wallet ${direction} recorded and added to the transaction history.`)
      setAmount('')
      setNote('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not adjust wallet balance.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className={styles.page}>
      <header className={styles.pageHeader}>
        <div>
          <p className={styles.eyebrow}>Account administration</p>
          <h1>Users</h1>
          <p>Find accounts, review wallet balances, and record audited balance adjustments.</p>
        </div>
        <div className={styles.accountCount}><FiUsers /><span><strong>{pagination.total.toLocaleString()}</strong><small>accounts</small></span></div>
      </header>

      {error ? <div className={styles.errorBanner} role="alert">{error}</div> : null}
      {notice ? <div className={styles.noticeBanner} role="status">{notice}</div> : null}

      <div className={styles.workspace}>
        <section className={styles.directory} aria-label="User directory">
          <div className={styles.directoryHeader}>
            <div><h2>Account directory</h2><p>Search by name or email address.</p></div>
            <button className={styles.refreshButton} type="button" onClick={() => loadUsers(search, page)} aria-label="Refresh users"><FiRefreshCw /></button>
          </div>
          <label className={styles.searchBox}>
            <FiSearch aria-hidden="true" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search users…" />
          </label>

          <div className={styles.userTableWrap}>
            <table className={styles.userTable}>
              <thead><tr><th>Account</th><th>Joined</th><th>Wallets</th></tr></thead>
              <tbody>
                {loading ? <tr><td colSpan="3" className={styles.tableMessage}>Loading accounts…</td></tr> : null}
                {!loading && !users.length ? <tr><td colSpan="3" className={styles.tableMessage}>No users match this search.</td></tr> : null}
                {!loading && users.map((user) => (
                  <tr
                    aria-selected={Number(user.id) === Number(selectedUserId)}
                    key={user.id}
                    className={Number(user.id) === Number(selectedUserId) ? styles.selectedRow : ''}
                    onClick={() => setSelectedUserId(user.id)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        setSelectedUserId(user.id)
                      }
                    }}
                    tabIndex={0}
                  >
                    <td>
                      <div className={styles.userIdentity}>
                        <span className={styles.avatar}>{initials(user.name, user.email)}</span>
                        <span className={styles.userCopy}><strong>{user.name || 'Unnamed user'}</strong><small>{user.email || 'No email'}</small><em className={user.email_verified ? styles.verified : styles.unverified}>{user.email_verified ? 'Verified' : 'Unverified'}</em></span>
                      </div>
                    </td>
                    <td className={styles.joinedCell}>{formatDate(user.created_at)}</td>
                    <td><span className={styles.walletCount}>{user.wallets?.length || 0}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className={styles.pagination}>
            <span>{startIndex}–{endIndex} of {pagination.total.toLocaleString()}</span>
            <div><button disabled={page <= 1 || loading} onClick={() => setPage((current) => current - 1)} type="button">Previous</button><span>Page {page} of {maxPage}</span><button disabled={page >= maxPage || loading} onClick={() => setPage((current) => current + 1)} type="button">Next</button></div>
          </div>
        </section>

        <aside className={styles.profilePanel}>
          {detailLoading || !selectedUser ? (
            <div className={styles.profileLoading}>{detailLoading ? 'Loading account details…' : 'Select an account to view details.'}</div>
          ) : (
            <>
              <header className={styles.profileHeader}>
                <span className={styles.profileAvatar}>{initials(selectedUser.name, selectedUser.email)}</span>
                <div className={styles.profileIdentity}><span className={styles.profileEyebrow}>User account · #{selectedUser.id}</span><h2>{selectedUser.name || 'Unnamed user'}</h2><p>{selectedUser.email}</p></div>
                <span className={styles.rolePill}><FiShield />{String(selectedUser.role || 'user').replace('_', ' ')}</span>
              </header>

              <section className={styles.walletSection}>
                <div className={styles.sectionHeading}><div><h3>Wallet balances</h3><p>Current balance by currency</p></div></div>
                <div className={styles.walletGrid}>
                  {(selectedUser.wallets || []).map((wallet) => (
                    <button className={`${styles.walletCard} ${String(wallet.currency_id) === String(currencyId) ? styles.walletCardSelected : ''}`} key={wallet.currency_id} onClick={() => setCurrencyId(String(wallet.currency_id))} type="button">
                      <span>{wallet.currency_code}</span><strong>{formatCurrencyAmount(wallet.balance, wallet.currency_code, wallet.decimal_places)}</strong><small>{wallet.status === 'missing' ? 'Wallet will be created on adjustment' : wallet.status}</small>
                    </button>
                  ))}
                </div>
              </section>

              {selectedUser.role === 'user' ? (
                <form className={styles.adjustmentForm} onSubmit={handleAdjust}>
                  <div className={styles.sectionHeading}><div><h3>Balance adjustment</h3><p>Every change creates a wallet ledger entry.</p></div></div>
                  <div className={styles.directionSwitch} role="group" aria-label="Adjustment type">
                    <button className={direction === 'credit' ? styles.directionActive : ''} onClick={() => setDirection('credit')} type="button"><FiArrowDownLeft /> Credit</button>
                    <button className={direction === 'debit' ? styles.directionDebitActive : ''} onClick={() => setDirection('debit')} type="button"><FiArrowUpRight /> Debit</button>
                  </div>
                  <div className={styles.formGrid}>
                    <label className={styles.field}><span>Currency</span><select value={currencyId} onChange={(event) => setCurrencyId(event.target.value)}>{(selectedUser.wallets || []).map((wallet) => <option key={wallet.currency_id} value={wallet.currency_id}>{wallet.currency_code} · {wallet.currency_name}</option>)}</select></label>
                    <label className={styles.field}><span>Amount</span><input required inputMode="decimal" min="0" step={selectedWallet?.currency_code === 'CRYPTO' ? '0.00000001' : '0.01'} type="number" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder={selectedWallet?.currency_code === 'CRYPTO' ? '0.00000000' : '0.00'} /></label>
                  </div>
                  <label className={styles.field}><span>Reason for adjustment</span><input required minLength="3" maxLength="180" value={note} onChange={(event) => setNote(event.target.value)} placeholder="For example: test wallet funding" /></label>
                  <button className={direction === 'credit' ? styles.submitCredit : styles.submitDebit} disabled={saving || !currencyId} type="submit">{saving ? 'Saving adjustment…' : `${direction === 'credit' ? 'Credit' : 'Debit'} wallet`}</button>
                </form>
              ) : <div className={styles.adminNotice}>Admin wallets are view-only here.</div>}

              <section className={styles.activitySection}>
                <div className={styles.sectionHeading}><div><h3>Recent wallet activity</h3><p>Latest 25 transactions</p></div></div>
                <div className={styles.activityList}>
                  {selectedUser.transactions?.length ? selectedUser.transactions.map((transaction) => (
                    <article className={styles.activityRow} key={transaction.id}>
                      <span className={transaction.type === 'credit' ? styles.activityIconCredit : styles.activityIconDebit}>{transaction.type === 'credit' ? <FiArrowDownLeft /> : <FiArrowUpRight />}</span>
                      <span className={styles.activityCopy}><strong>{transaction.description || `${transaction.type} transaction`}</strong><small>{formatDate(transaction.created_at)} · {transaction.status}</small></span>
                      <strong className={transaction.type === 'credit' ? styles.creditAmount : styles.debitAmount}>{transaction.type === 'credit' ? '+' : '−'}{formatCurrencyAmount(transaction.amount, transaction.currency_code, transaction.decimal_places)}</strong>
                    </article>
                  )) : <p className={styles.noActivity}>No wallet transactions yet.</p>}
                </div>
              </section>
            </>
          )}
        </aside>
      </div>
    </section>
  )
}
