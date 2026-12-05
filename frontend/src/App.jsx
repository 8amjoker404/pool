import { BrowserRouter, Navigate, Routes, Route } from 'react-router-dom'
import Home from './pages/home/Home'
import Login from './pages/auth/login/Login'
import Signup from './pages/auth/signup/Signup'
import VerifyEmail from './pages/auth/verifyEmail/VerifyEmail'
import AdminLogin from './pages/admin/login/AdminLogin'
import CreatePoolModalProvider from './components/createPoolModal/CreatePoolModalProvider'
import RequireAuthRoute from './components/auth/RequireAuthRoute'
import RequireAdminRoute from './components/auth/RequireAdminRoute'
import RequireSuperAdminRoute from './components/auth/RequireSuperAdminRoute'
import AdminLayout from './components/adminLayout/AdminLayout'
import AdminDashboard from './pages/admin/dashboard/AdminDashboard'
import AdminPools from './pages/admin/pools/AdminPools'
import AdminAccount from './pages/admin/account/AdminAccount'
import AdminRegister from './pages/admin/register/AdminRegister'
import AdminPasskeys from './pages/admin/passkeys/AdminPasskeys'
import AdminPoolSubmissions from './pages/admin/poolSubmissions/AdminPoolSubmissions'
import AdminUsers from './pages/admin/users/AdminUsers'
import AccountDashboard from './pages/account/AccountDashboard'
import AccountWallets from './pages/account/AccountWallets'
import PoolResultsPage from './pages/results/PoolResultsPage'

function App() {
  return (
    <CreatePoolModalProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/results" element={<PoolResultsPage />} />
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/verify-email" element={<VerifyEmail />} />
          <Route element={<RequireAuthRoute />}>
            <Route path="/account" element={<AccountDashboard />} />
            <Route path="/wallet" element={<AccountWallets />} />
          </Route>
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/admin/register" element={<AdminRegister />} />
          <Route element={<RequireAdminRoute />}>
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<Navigate to="/admin/dashboard" replace />} />
              <Route path="dashboard" element={<AdminDashboard />} />
              <Route path="account" element={<AdminAccount />} />
              <Route path="users" element={<AdminUsers />} />
              <Route path="pools" element={<AdminPools view="existing" />} />
              <Route path="pools/create" element={<AdminPools view="create" />} />
              <Route path="pools/existing" element={<Navigate to="/admin/pools" replace />} />
              <Route path="pools/submissions" element={<AdminPoolSubmissions />} />
              <Route element={<RequireSuperAdminRoute />}>
                <Route path="passkeys" element={<AdminPasskeys />} />
              </Route>
            </Route>
          </Route>
        </Routes>
      </BrowserRouter>
    </CreatePoolModalProvider>
  )
}

export default App
