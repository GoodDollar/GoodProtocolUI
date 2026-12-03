/* eslint-env jest, es2021 */

import React, { act } from 'react'
import { createRoot, Root } from 'react-dom/client'
import { ReserveAlternativeCheck, useReserveAlternative } from './useReserveAlternative'

describe('Reserve alternative freshness', () => {
    let root: Root
    let container: HTMLDivElement
    let latest: number | undefined
    const now = 100000

    function View({ source, check }: { source?: number; check: ReserveAlternativeCheck }) {
        latest = useReserveAlternative(source, true, check)
        return null
    }

    beforeEach(() => {
        jest.useFakeTimers()
        jest.spyOn(Date, 'now').mockReturnValue(now)
        ;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true
        container = document.createElement('div')
        root = createRoot(container)
    })

    afterEach(() => {
        act(() => root.unmount())
        jest.useRealTimers()
        jest.restoreAllMocks()
        delete (globalThis as any).IS_REACT_ACT_ENVIRONMENT
    })

    it('expires a recommendation at its check timestamp without needing another render', async () => {
        const check = jest.fn().mockResolvedValue({ chainId: 50, checkedAt: now - 14000 })
        await act(async () => root.render(React.createElement(View, { source: 42220, check })))
        expect(latest).toBe(50)
        await act(async () => {
            jest.advanceTimersByTime(999)
        })
        expect(latest).toBe(50)
        await act(async () => {
            jest.advanceTimersByTime(1)
        })
        expect(latest).toBeUndefined()
        expect(check).toHaveBeenCalledTimes(1)
    })

    it.each([
        { chainId: 50, checkedAt: now - 15000 },
        { chainId: 50, checkedAt: now + 1 },
        { chainId: 42220, checkedAt: now },
        undefined,
    ])('does not recommend an invalid or mismatched result: %p', async (result) => {
        const check = jest.fn().mockResolvedValue(result)
        await act(async () => root.render(React.createElement(View, { source: 42220, check })))
        expect(latest).toBeUndefined()
    })

    it('ignores a pending result after close and allows a fresh result on reopen', async () => {
        let resolve!: (result: { chainId: number; checkedAt: number }) => void
        const check = jest
            .fn()
            .mockImplementationOnce(
                () =>
                    new Promise((done) => {
                        resolve = done
                    })
            )
            .mockResolvedValue({ chainId: 50, checkedAt: now })
        await act(async () => root.render(React.createElement(View, { source: 42220, check })))
        await act(async () => root.render(React.createElement(View, { source: undefined, check })))
        await act(async () => resolve({ chainId: 50, checkedAt: now }))
        expect(latest).toBeUndefined()
        await act(async () => root.render(React.createElement(View, { source: 42220, check })))
        expect(latest).toBe(50)
    })
})
