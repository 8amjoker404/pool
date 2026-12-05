import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  FiActivity,
  FiArrowRight,
  FiCheckCircle,
  FiClock,
  FiLayers,
  FiPlus,
  FiUsers,
} from 'react-icons/fi'
import { fetchAdminPools } from '../../../api/adminPoolApi'
import { fetchUserProfile } from '../../../api/userApi'
import { setSession, getStoredUser } from '../../../api/session'
import { formatCurrencyAmount } from '../../../utils/currency'
import styles from './AdminDashboard.module.css'

const STATUS_LABELS = {
  awaiting_result: 'Awaiting result',
  under_review: 'Under review',
}

function formatStatus(value) {
  return STATUS_LABELS[value] || String(value || 'unknown').replaceAll('_', ' ')
}

function formatDate(value) {
  if (!value) return 'Schedule not set'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Schedule not set'
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function getStatusTone(pool) {
  if (pool.review_status === 'under_review') return styles.statusReview
  if (pool.status === 'open') return styles.statusOpen
  if (pool.status === 'awaiting_result') return styles.statusAwaiting
  if (pool.status === 'settled') return styles.statusSettled
  if (pool.status === 'cancelled') return styles.statusCancelled
  return styles.statusNeutral
}

export default function AdminDashboard() {
  const [user, setUser] = useState(getStoredUser())
  const [pools, setPools] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true

    async function load() {
      try {
        const [profile, nextPools] = await Promise.all([fetchUserProfile(), fetchAdminPools()])
        if (!active) return
        setUser(profile)
        setPools(nextPools)
        setSession({ user: profile })
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Could not load the overview.')
      } finally {
        if (active) setLoading(false)
      }
    }

    load()
    return () => { active = false }
  }, [])

  const stats = useMemo(() => [
    { label: 'Total pools', value: pools.length, icon: FiLayers, note: 'Across all categories', tone: 'neutral' },
    { label: 'Open pools', value: pools.filter((pool) => pool.status === 'open').length, icon: FiActivity, note: 'Accepting entries', tone: 'green' },
    { label: 'Needs review', value: pools.filter((pool) => pool.review_status === 'under_review').length, icon: FiUsers, note: 'User submissions', tone: 'amber' },
    { label: 'Awaiting results', value: pools.filter((pool) => pool.status === 'awaiting_result').length, icon: FiClock, note: 'Ready for outcome', tone: 'blue' },
  ], [pools])

  const recentPools = useMemo(
    () => [...pools].sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0)).slice(0, 6),
    [pools],
  )
  const reviewCount = stats[2].value
  const resultCount = stats[3].value

  return (
    <section className={styles.page}>
      <header className={styles.pageHeader}>
        <div>
          <p className={styles.eyebrow}>Operations overview</p>
          <h1 className={styles.title}>Good day, {user?.name?.split(' ')[0] || 'Admin'}</h1>
          <p className={styles.subtitle}>A live view of pool activity and the work that needs your attention.</p>
        </div>
        <div className={styles.headerActions}>
          <Link className={styles.secondaryAction} to="/admin/pools"><FiLayers /> All pools</Link>
          <Link className={styles.primaryAction} to="/admin/pools/create"><FiPlus /> Create pool</Link>
        </div>
      </header>

      {error && <div className={styles.errorBanner} role="alert">{error}</div>}

      <div className={styles.statsGrid}>
        {stats.map(({ label, value, icon: Icon, note, tone }) => (
          <article className={styles.statCard} key={label}>
            <div className={`${styles.statIcon} ${styles[`statIcon_${tone}`]}`}><Icon aria-hidden="true" /></div>
            <div className={styles.statDetails}>
              <span>{label}</span>
              <strong>{loading ? <i className={styles.numberSkeleton} /> : value}</strong>
            </div>
            <small>{note}</small>
          </article>
        ))}
      </div>

      <div className={styles.dashboardGrid}>
        <section className={styles.panel}>
          <div className={styles.panelHeader}>
            <div>
              <p className={styles.panelEyebrow}>Recent activity</p>
              <h2>Latest pools</h2>
            </div>
            <Link className={styles.textLink} to="/admin/pools">View all <FiArrowRight /></Link>
          </div>

          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead><tr><th>Pool</th><th>Status</th><th>Category</th><th>Entries</th><th>Pool value</th></tr></thead>
              <tbody>
                {loading ? (
                  Array.from({ length: 4 }, (_, index) => <tr key={`skeleton-${index}`}><td colSpan="5"><span className={styles.rowSkeleton} /></td></tr>)
                ) : recentPools.length ? (
                  recentPools.map((pool) => (
                    <tr key={pool.id}>
                      <td><strong className={styles.poolName}>{pool.title}</strong><small className={styles.poolDate}>{formatDate(pool.created_at)}</small></td>
                      <td><span className={`${styles.statusBadge} ${getStatusTone(pool)}`}>{formatStatus(pool.review_status === 'under_review' ? pool.review_status : pool.status)}</span></td>
                      <td>{pool.category_name || 'Uncategorized'}</td>
                      <td>{Number(pool.total_pool_entries || 0).toLocaleString()}</td>
                      <td className={styles.moneyCell}>{formatCurrencyAmount(pool.total_pool_amount, pool.currency_code, pool.currency_decimal_places)}</td>
                    </tr>
                  ))
                ) : (
                  <tr><td className={styles.emptyCell} colSpan="5"><span className={styles.emptyIcon}><FiLayers /></span><strong>No pools yet</strong><small>Create a pool or review user submissions to get started.</small></td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <aside className={styles.attentionPanel}>
          <div className={styles.attentionHeading}>
            <span className={styles.attentionIcon}><FiActivity /></span>
            <div><p className={styles.panelEyebrow}>Action center</p><h2>Needs attention</h2></div>
          </div>
          <Link className={styles.attentionRow} to="/admin/pools/submissions">
            <span className={styles.attentionCount}>{loading ? '—' : reviewCount}</span>
            <span><strong>Pool submissions</strong><small>Review and publish community pools</small></span>
            <FiArrowRight />
          </Link>
          <Link className={styles.attentionRow} to="/admin/pools">
            <span className={styles.attentionCount}>{loading ? '—' : resultCount}</span>
            <span><strong>Settle outcomes</strong><small>Record results for completed pools</small></span>
            <FiArrowRight />
          </Link>
          <div className={styles.systemNote}><FiCheckCircle /><span><strong>Workspace is ready</strong><small>Pool changes are reflected across the public marketplace.</small></span></div>
        </aside>
      </div>
    </section>
  )
}
