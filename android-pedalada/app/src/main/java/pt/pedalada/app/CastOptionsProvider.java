package pt.pedalada.app;

import android.content.Context;

import com.google.android.gms.cast.framework.CastOptions;
import com.google.android.gms.cast.framework.OptionsProvider;
import com.google.android.gms.cast.framework.SessionProvider;

import java.util.List;

/** Diz ao Google Cast qual é a aplicação receptora da Pedalada (o ecrã da TV). */
public class CastOptionsProvider implements OptionsProvider {
    @Override
    public CastOptions getCastOptions(Context contexto) {
        return new CastOptions.Builder()
                .setReceiverApplicationId(contexto.getString(R.string.cast_app_id))
                .setStopReceiverApplicationWhenEndingSession(true)
                .build();
    }

    @Override
    public List<SessionProvider> getAdditionalSessionProviders(Context contexto) {
        return null;
    }
}
