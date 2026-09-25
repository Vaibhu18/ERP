import AppProviders from "./providers/AppProviders"
import AppRoutes from "./router/AppRouter"

function App() {
  return (
    <>
      <AppProviders>
        <AppRoutes />
      </AppProviders>
    </>
  )
}

export default App
