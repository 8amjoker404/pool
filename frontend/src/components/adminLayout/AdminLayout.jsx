import { useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  FiActivity,
  FiArrowUpRight,
  FiChevronDown,
  FiChevronLeft,
  FiChevronRight,
  FiCreditCard,
  FiExternalLink,
  FiGrid,
  FiHome,
  FiKey,
  FiLogOut,
  FiMenu,
  FiPlus,
  FiUsers,
  FiX,
} from 'react-icons/fi'
import { clearSession, getStoredUser, isSuperAdminUser } from '../../api/session'
import styles from './AdminLayout.module.css'

const poolLinks = [
  { to: '/admin/pools/create', label: 'Create pool', icon: FiPlus },
  { to: '/admin/pools', label: 'All pools', icon: FiGrid },
  { to: '/admin/pools/submissions', label: 'Review submissions', icon: FiUsers },
]

function initials(name) {
  return String(name || 'Admin')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('')
}

function NavItem({ to, label, icon: Icon, compact, onNavigate }) {
  return (
    <NavLink
      aria-label={compact ? label : undefined}
      className={({ isActive }) => `${styles.navLink} ${isActive ? styles.navLinkActive : ''}`}
      onClick={onNavigate}
      title={compact ? label : undefined}
      to={to}
    >
      <Icon className={styles.navIcon} aria-hidden="true" />
      {!compact && <span className={styles.navLabel}>{label}</span>}
    </NavLink>
  )
}

function Navigation({ compact = false, isSuperAdmin, pathname, onNavigate, onExpand }) {
  const [poolsExpanded, setPoolsExpanded] = useState(pathname.startsWith('/admin/pools'))
  const poolsActive = pathname.startsWith('/admin/pools')

  return (
    <nav className={styles.nav} aria-label="Admin navigation">
      <span className={styles.navCaption}>Workspace</span>
      <NavItem compact={compact} icon={FiHome} label="Overview" onNavigate={onNavigate} to="/admin/dashboard" />
      <NavItem compact={compact} icon={FiCreditCard} label="Wallet & fees" onNavigate={onNavigate} to="/admin/account" />
      <NavItem compact={compact} icon={FiUsers} label="Users" onNavigate={onNavigate} to="/admin/users" />

      <div className={styles.navGroup}>
        <button
          aria-expanded={poolsExpanded}
          aria-label={compact ? 'Toggle pool navigation' : undefined}
          className={`${styles.navLink} ${poolsActive ? styles.navLinkActive : ''}`}
          onClick={() => compact ? onExpand?.() : setPoolsExpanded((expanded) => !expanded)}
          title={compact ? 'Pools' : undefined}
          type="button"
        >
          <FiActivity className={styles.navIcon} aria-hidden="true" />
          {!compact && <span className={styles.navLabel}>Pool operations</span>}
          {!compact && <FiChevronDown className={`${styles.navChevron} ${poolsExpanded ? styles.navChevronOpen : ''}`} />}
        </button>
        {!compact && poolsExpanded && (
          <div className={styles.subNav}>
            {poolLinks.map(({ to, label, icon: Icon }) => (
              <NavLink
                className={({ isActive }) => `${styles.subNavLink} ${isActive ? styles.subNavLinkActive : ''}`}
                key={to}
                onClick={onNavigate}
                to={to}
              >
                <Icon aria-hidden="true" />
                <span>{label}</span>
              </NavLink>
            ))}
          </div>
        )}
      </div>

      {isSuperAdmin && (
        <NavItem compact={compact} icon={FiKey} label="Access keys" onNavigate={onNavigate} to="/admin/passkeys" />
      )}

      <span className={styles.navCaption}>Shortcuts</span>
      <a className={styles.navLink} href="/" rel="noreferrer" target="_blank" title={compact ? 'Public site' : undefined}>
        <FiExternalLink className={styles.navIcon} aria-hidden="true" />
        {!compact && <span className={styles.navLabel}>Public site</span>}
        {!compact && <FiArrowUpRight className={styles.externalIcon} aria-hidden="true" />}
      </a>
    </nav>
  )
}

export default function AdminLayout() {
  const navigate = useNavigate()
  const location = useLocation()
  const user = getStoredUser()
  const isSuperAdmin = isSuperAdminUser(user)
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false)
  const [isDesktopCollapsed, setIsDesktopCollapsed] = useState(false)
  const activeTitle = location.pathname.includes('/submissions')
    ? 'Review submissions'
    : location.pathname.includes('/pools/create')
      ? 'Create pool'
      : location.pathname.includes('/pools')
        ? 'All pools'
        : location.pathname.includes('/passkeys')
          ? 'Access keys'
          : location.pathname.includes('/users')
            ? 'Users'
          : location.pathname.includes('/account')
            ? 'Wallet & fees'
            : 'Overview'

  const logOut = () => {
    clearSession()
    navigate('/admin/login')
  }

  const closeMobileNav = () => setIsMobileNavOpen(false)

  return (
    <div className={`${styles.app} ${isDesktopCollapsed ? styles.appCollapsed : ''}`}>
      <header className={styles.mobileTopbar}>
        <button aria-label="Open admin navigation" className={styles.mobileMenuButton} onClick={() => setIsMobileNavOpen(true)} type="button">
          <FiMenu />
        </button>
        <div className={styles.mobileBrand}>
          <span className={styles.brandMark}>W</span>
          <strong>{activeTitle}</strong>
        </div>
        <button aria-label="Log out" className={styles.mobileLogoutButton} onClick={logOut} type="button">
          <FiLogOut />
        </button>
      </header>

      <aside className={styles.sidebar}>
        <div className={styles.sidebarTop}>
          <NavLink aria-label="WePool admin overview" className={styles.brand} to="/admin/dashboard">
            <span className={styles.brandMark}>W</span>
            {!isDesktopCollapsed && (
              <span className={styles.brandCopy}>
                <strong>WePool</strong>
                <small>OPERATIONS</small>
              </span>
            )}
          </NavLink>
          <button
            aria-label={isDesktopCollapsed ? 'Expand navigation' : 'Collapse navigation'}
            className={styles.collapseButton}
            onClick={() => setIsDesktopCollapsed((collapsed) => !collapsed)}
            type="button"
          >
            {isDesktopCollapsed ? <FiChevronRight /> : <FiChevronLeft />}
          </button>
        </div>

        <div className={styles.sidebarNav}>
          <Navigation compact={isDesktopCollapsed} isSuperAdmin={isSuperAdmin} onExpand={() => setIsDesktopCollapsed(false)} onNavigate={closeMobileNav} pathname={location.pathname} />
        </div>

        <div className={styles.sidebarFooter}>
          <div className={styles.accountSummary}>
            <span className={styles.avatar}>{initials(user?.name)}</span>
            {!isDesktopCollapsed && (
              <span className={styles.accountCopy}>
                <strong>{user?.name || 'Admin'}</strong>
                <small>{isSuperAdmin ? 'Super administrator' : 'Administrator'}</small>
              </span>
            )}
          </div>
          <button className={styles.logoutButton} onClick={logOut} title={isDesktopCollapsed ? 'Log out' : undefined} type="button">
            <FiLogOut aria-hidden="true" />
            {!isDesktopCollapsed && <span>Log out</span>}
          </button>
        </div>
      </aside>

      <main className={styles.main}>
        <header className={styles.topbar}>
          <div className={styles.breadcrumbs}>
            <span>Admin</span><FiChevronRight aria-hidden="true" /><strong>{activeTitle}</strong>
          </div>
          <div className={styles.topbarActions}>
            <span className={styles.roleBadge}>{isSuperAdmin ? 'Super admin' : 'Admin'}</span>
            <span className={styles.topbarAvatar}>{initials(user?.name)}</span>
          </div>
        </header>
        <div className={styles.contentShell}>
          <Outlet />
        </div>
      </main>

      {isMobileNavOpen && (
        <div className={styles.mobileOverlay} onClick={closeMobileNav}>
          <aside className={styles.mobileDrawer} onClick={(event) => event.stopPropagation()}>
            <div className={styles.drawerHeader}>
              <NavLink className={styles.brand} onClick={closeMobileNav} to="/admin/dashboard">
                <span className={styles.brandMark}>W</span>
                <span className={styles.brandCopy}><strong>WePool</strong><small>OPERATIONS</small></span>
              </NavLink>
              <button aria-label="Close navigation" className={styles.mobileCloseButton} onClick={closeMobileNav} type="button"><FiX /></button>
            </div>
            <Navigation isSuperAdmin={isSuperAdmin} onNavigate={closeMobileNav} pathname={location.pathname} />
            <div className={styles.drawerFooter}>
              <div className={styles.accountSummary}>
                <span className={styles.avatar}>{initials(user?.name)}</span>
                <span className={styles.accountCopy}><strong>{user?.name || 'Admin'}</strong><small>{user?.email || 'Admin account'}</small></span>
              </div>
              <button className={styles.logoutButton} onClick={logOut} type="button"><FiLogOut /><span>Log out</span></button>
            </div>
          </aside>
        </div>
      )}
    </div>
  )
}
