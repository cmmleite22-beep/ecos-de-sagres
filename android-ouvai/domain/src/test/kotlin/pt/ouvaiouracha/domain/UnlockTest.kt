package pt.ouvaiouracha.domain

import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import pt.ouvaiouracha.domain.model.ErrorReason
import pt.ouvaiouracha.domain.model.GameException
import pt.ouvaiouracha.domain.model.HostAccess
import pt.ouvaiouracha.domain.model.StorePurchase
import pt.ouvaiouracha.domain.model.UnlockResult
import pt.ouvaiouracha.domain.repo.AccessRepository
import pt.ouvaiouracha.domain.repo.PlayStore
import pt.ouvaiouracha.domain.usecase.Unlock

class UnlockTest {
    /** Servidor de teste: só aceita tokens «bom-…», como o verdadeiro só aceita o que a Google Play confirma. */
    private class Server : AccessRepository {
        var access = HostAccess(paid = false, freeUsed = 8, freeGames = 8, freeLeft = 0)
        val received = mutableListOf<String>()
        override suspend fun status() = access
        override suspend fun registerPurchase(token: String): HostAccess {
            received += token
            if (token == "limite") throw GameException(ErrorReason.PURCHASE_LIMIT)
            if (token.startsWith("bom-")) access = access.copy(paid = true)
            return access
        }
    }

    private class Store(var next: StorePurchase = StorePurchase.Cancelled, var owned: List<String> = emptyList()) : PlayStore {
        override suspend fun price() = "3,99 €"
        override suspend fun buy() = next
        override suspend fun ownedTokens() = owned
    }

    @Test fun compra_soDesbloqueiaDepoisDeOServidorConfirmar() = runTest {
        val server = Server()
        val r = Unlock(server, Store(StorePurchase.Bought("bom-123"))).buy()
        assertTrue(r is UnlockResult.Unlocked)
        assertEquals(listOf("bom-123"), server.received)
        assertTrue(server.status().canStart)
    }

    @Test fun tokenQueOServidorNaoConfirma_naoDesbloqueia() = runTest {
        val server = Server()
        assertEquals(UnlockResult.Pending, Unlock(server, Store(StorePurchase.Bought("falso"))).buy())
        assertEquals(false, server.status().canStart)
    }

    @Test fun cancelarPendenteOuSemLoja_naoChamaOServidor() = runTest {
        val server = Server()
        assertEquals(UnlockResult.Cancelled, Unlock(server, Store(StorePurchase.Cancelled)).buy())
        assertEquals(UnlockResult.Pending, Unlock(server, Store(StorePurchase.Pending)).buy())
        assertEquals(UnlockResult.StoreUnavailable, Unlock(server, Store(StorePurchase.Unavailable)).buy())
        assertTrue(server.received.isEmpty())
    }

    @Test fun restaurar_experimentaAsComprasDaContaAteUmaSerAceite() = runTest {
        val server = Server()
        assertEquals(UnlockResult.NothingToRestore, Unlock(server, Store(owned = emptyList())).restore())
        val r = Unlock(server, Store(owned = listOf("velho", "bom-9"))).restore()
        assertTrue(r is UnlockResult.Unlocked)
        assertEquals(listOf("velho", "bom-9"), server.received)
    }

    @Test fun restaurar_emDemasiadosTelemoveis_dizPorque() = runTest {
        assertEquals(UnlockResult.Failed(ErrorReason.PURCHASE_LIMIT), Unlock(Server(), Store(owned = listOf("limite"))).restore())
    }
}
