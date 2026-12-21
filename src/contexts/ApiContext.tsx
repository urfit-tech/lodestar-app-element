import { ApolloProvider } from '@apollo/client'
import { useMemo } from 'react'
import { ApolloClientOptions, createApolloClient } from '../helpers/apollo'
import { useAuth } from './AuthContext'

// FIX ME: 因 Hasura 端的 GraphQL 請求。GET_PROGRAM_COLLECTION 時會有未知偶發錯誤，暫時使用 Retry 機制先解決問題，需要找到根本原因
const graphQLRetryCallbacks: ApolloClientOptions['graphQLRetryCallbacks'] = [
  (count, operation, errors) =>
    operation.operationName === 'GET_PROGRAM_COLLECTION' &&
    count < 3 &&
    (errors || []).some(error => error.extensions?.code === 'validation-failed'),
]

export const ApiProvider: React.FC<{ appId: string }> = ({ appId, children }) => {
  const { authToken } = useAuth()

  // One client per app and auth token. The auth context changes more often than the token does (isAuthenticating
  // flips twice while the token is refreshed), and a new client starts with an empty cache, so building it on every
  // render sent every query below this provider again and made its consumers show their loading state again.
  const apolloClient = useMemo(
    () =>
      createApolloClient(
        { appId, authToken, graphQLRetryCallbacks },
        {
          'invalid-jwt': window.location.reload,
        },
      ),
    [appId, authToken],
  )

  return <ApolloProvider client={apolloClient}>{children}</ApolloProvider>
}
