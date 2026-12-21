import { ApolloClient, useApolloClient } from '@apollo/client'
import React from 'react'
import { render, unmountComponentAtNode } from 'react-dom'
import { act } from 'react-dom/test-utils'
import { ApiProvider } from './ApiContext'

const mockCreateApolloClient = jest.fn()
let mockAuth: { authToken: string | null; isAuthenticating: boolean }

jest.mock('../helpers/apollo', () => ({
  createApolloClient: (...args: unknown[]) => mockCreateApolloClient(...args),
}))

jest.mock('./AuthContext', () => ({
  // a new object on every call, like the value AuthProvider hands out on every render
  useAuth: () => ({ ...mockAuth }),
}))

describe('ApiProvider', () => {
  let container: HTMLDivElement
  let seenClients: ApolloClient<object>[]

  const ClientProbe: React.FC = () => {
    seenClients.push(useApolloClient())
    return null
  }

  const renderProvider = (appId = 'demo-app') => {
    act(() => {
      render(
        <ApiProvider appId={appId}>
          <ClientProbe />
        </ApiProvider>,
        container,
      )
    })
  }

  beforeEach(() => {
    const { ApolloClient: RealApolloClient, InMemoryCache } = jest.requireActual('@apollo/client')
    mockCreateApolloClient.mockReset().mockImplementation(() => new RealApolloClient({ cache: new InMemoryCache() }))
    mockAuth = { authToken: null, isAuthenticating: false }
    seenClients = []
    container = document.createElement('div')
    document.body.appendChild(container)
  })

  afterEach(() => {
    unmountComponentAtNode(container)
    container.remove()
  })

  it('keeps one client while the auth context changes without a new token', () => {
    renderProvider()
    mockAuth = { authToken: null, isAuthenticating: true }
    renderProvider()
    mockAuth = { authToken: null, isAuthenticating: false }
    renderProvider()

    expect(mockCreateApolloClient).toHaveBeenCalledTimes(1)
    expect(mockCreateApolloClient.mock.calls[0][0]).toMatchObject({ appId: 'demo-app', authToken: null })
    expect(seenClients).toHaveLength(3)
    expect(new Set(seenClients).size).toBe(1)
  })

  it('builds a new client when the auth token changes', () => {
    renderProvider()
    mockAuth = { authToken: 'token-a', isAuthenticating: true }
    renderProvider()
    mockAuth = { authToken: 'token-a', isAuthenticating: false }
    renderProvider()

    expect(mockCreateApolloClient).toHaveBeenCalledTimes(2)
    expect(mockCreateApolloClient.mock.calls[1][0]).toMatchObject({ appId: 'demo-app', authToken: 'token-a' })
    expect(seenClients[1]).not.toBe(seenClients[0])
    expect(seenClients[2]).toBe(seenClients[1])

    mockAuth = { authToken: null, isAuthenticating: false }
    renderProvider()

    expect(mockCreateApolloClient).toHaveBeenCalledTimes(3)
    expect(mockCreateApolloClient.mock.calls[2][0]).toMatchObject({ authToken: null })
    expect(seenClients[3]).not.toBe(seenClients[2])
  })

  it('builds a new client when the app changes', () => {
    renderProvider('app-a')
    renderProvider('app-b')

    expect(mockCreateApolloClient).toHaveBeenCalledTimes(2)
    expect(mockCreateApolloClient.mock.calls[1][0]).toMatchObject({ appId: 'app-b' })
    expect(seenClients[1]).not.toBe(seenClients[0])
  })

  it('still retries GET_PROGRAM_COLLECTION on validation-failed, up to three times', () => {
    renderProvider()

    const [retry] = mockCreateApolloClient.mock.calls[0][0].graphQLRetryCallbacks
    const failed = [{ extensions: { code: 'validation-failed' } }]
    expect(retry(0, { operationName: 'GET_PROGRAM_COLLECTION' }, failed)).toBe(true)
    expect(retry(3, { operationName: 'GET_PROGRAM_COLLECTION' }, failed)).toBe(false)
    expect(retry(0, { operationName: 'GET_APP' }, failed)).toBe(false)
    expect(retry(0, { operationName: 'GET_PROGRAM_COLLECTION' }, [{ extensions: { code: 'other' } }])).toBe(false)
  })
})
