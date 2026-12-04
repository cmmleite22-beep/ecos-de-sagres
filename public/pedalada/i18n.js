// Línguas da Pedalada. A app está escrita em português (de Portugal); este ficheiro traduz o que aparece no ecrã.
// Funciona sobre a página: sempre que um texto aparece, procura-o na tabela T e troca-o pela tradução.
// Os números são postos de lado («# km») e voltam ao sítio depois de traduzir. O que não estiver na tabela fica em português.
// Colunas de T: português, português do Brasil ('' = igual), inglês, francês, espanhol, alemão.
(function (P) {
  'use strict';
  var LINGUAS = ['pt', 'pt-BR', 'en', 'fr', 'es', 'de'];
  var NOMES = { pt: 'Português', 'pt-BR': 'Português (Brasil)', en: 'English', fr: 'Français', es: 'Español', de: 'Deutsch' };
  var LOCALES = { pt: 'pt-PT', 'pt-BR': 'pt-BR', en: 'en-GB', fr: 'fr-FR', es: 'es-ES', de: 'de-DE' };
  var T = [
    // ----- início -----
    ['TV', '', 'TV', 'TV', 'TV', 'TV'],
    ['Bicicleta desligada', 'Bicicleta desconectada', 'Bike not connected', 'Vélo déconnecté', 'Bicicleta desconectada', 'Rad nicht verbunden'],
    ['Passadeira desligada', 'Esteira desconectada', 'Treadmill not connected', 'Tapis déconnecté', 'Cinta desconectada', 'Laufband nicht verbunden'],
    ['Bicicleta ligada', 'Bicicleta conectada', 'Bike connected', 'Vélo connecté', 'Bicicleta conectada', 'Rad verbunden'],
    ['Passadeira ligada', 'Esteira conectada', 'Treadmill connected', 'Tapis connecté', 'Cinta conectada', 'Laufband verbunden'],
    ['Bicicleta de demonstração', '', 'Demo bike', 'Vélo de démonstration', 'Bicicleta de demostración', 'Demo-Rad'],
    ['Passadeira de demonstração', 'Esteira de demonstração', 'Demo treadmill', 'Tapis de démonstration', 'Cinta de demostración', 'Demo-Laufband'],
    ['🚲 Bicicleta', '', '🚲 Bike', '🚲 Vélo', '🚲 Bicicleta', '🚲 Rad'],
    ['🏃 Corrida', '', '🏃 Run', '🏃 Course', '🏃 Carrera', '🏃 Laufen'],
    ['🚶 Caminhada', '', '🚶 Walk', '🚶 Marche', '🚶 Caminata', '🚶 Gehen'],
    ['Liga a tua bicicleta', 'Conecte sua bicicleta', 'Connect your bike', 'Connecte ton vélo', 'Conecta tu bicicleta', 'Verbinde dein Rad'],
    ['Liga a tua passadeira', 'Conecte sua esteira', 'Connect your treadmill', 'Connecte ton tapis de course', 'Conecta tu cinta', 'Verbinde dein Laufband'],
    ['Para ligar a bicicleta usa a app Android Pedalada (ou o Chrome). Aqui podes experimentar com a bicicleta de demonstração.', 'Para conectar a bicicleta, use o app Android Pedalada (ou o Chrome). Aqui você pode experimentar com a bicicleta de demonstração.', 'To connect a bike, use the Pedalada Android app (or Chrome). Here you can try it with the demo bike.', 'Pour connecter le vélo, utilise l’appli Android Pedalada (ou Chrome). Ici tu peux essayer avec le vélo de démonstration.', 'Para conectar la bicicleta usa la app Android Pedalada (o Chrome). Aquí puedes probar con la bicicleta de demostración.', 'Zum Verbinden des Rads nutze die Android-App Pedalada (oder Chrome). Hier kannst du es mit dem Demo-Rad ausprobieren.'],
    ['Para ligar a passadeira usa a app Android Pedalada (ou o Chrome). Aqui podes experimentar com a passadeira de demonstração.', 'Para conectar a esteira, use o app Android Pedalada (ou o Chrome). Aqui você pode experimentar com a esteira de demonstração.', 'To connect a treadmill, use the Pedalada Android app (or Chrome). Here you can try it with the demo treadmill.', 'Pour connecter le tapis, utilise l’appli Android Pedalada (ou Chrome). Ici tu peux essayer avec le tapis de démonstration.', 'Para conectar la cinta usa la app Android Pedalada (o Chrome). Aquí puedes probar con la cinta de demostración.', 'Zum Verbinden des Laufbands nutze die Android-App Pedalada (oder Chrome). Hier kannst du es mit dem Demo-Laufband ausprobieren.'],
    ['Liga a bicicleta e o Bluetooth do telemóvel. Fecha o Zwift ou outras apps que estejam ligadas a ela.', 'Ligue a bicicleta e o Bluetooth do celular. Feche o Zwift ou outros apps que estejam conectados a ela.', 'Turn on the bike and your phone’s Bluetooth. Close Zwift or any other app connected to it.', 'Allume le vélo et le Bluetooth du téléphone. Ferme Zwift ou les autres applis qui y sont connectées.', 'Enciende la bicicleta y el Bluetooth del móvil. Cierra Zwift u otras apps que estén conectadas a ella.', 'Schalte das Rad und Bluetooth am Handy ein. Schließe Zwift und andere Apps, die damit verbunden sind.'],
    ['Liga a passadeira e o Bluetooth do telemóvel. Fecha outras apps que estejam ligadas a ela. A app nunca mexe na velocidade do tapete.', 'Ligue a esteira e o Bluetooth do celular. Feche outros apps que estejam conectados a ela. O app nunca mexe na velocidade da esteira.', 'Turn on the treadmill and your phone’s Bluetooth. Close other apps connected to it. The app never changes the belt speed.', 'Allume le tapis et le Bluetooth du téléphone. Ferme les autres applis qui y sont connectées. L’appli ne touche jamais à la vitesse du tapis.', 'Enciende la cinta y el Bluetooth del móvil. Cierra otras apps que estén conectadas a ella. La app nunca cambia la velocidad de la cinta.', 'Schalte das Laufband und Bluetooth am Handy ein. Schließe andere Apps, die damit verbunden sind. Die App ändert nie die Bandgeschwindigkeit.'],
    ['Ligar bicicleta', 'Conectar bicicleta', 'Connect bike', 'Connecter le vélo', 'Conectar bicicleta', 'Rad verbinden'],
    ['Ligar passadeira', 'Conectar esteira', 'Connect treadmill', 'Connecter le tapis', 'Conectar cinta', 'Laufband verbinden'],
    ['Experimentar sem bicicleta', '', 'Try without a bike', 'Essayer sans vélo', 'Probar sin bicicleta', 'Ohne Rad ausprobieren'],
    ['Experimentar sem passadeira', 'Experimentar sem esteira', 'Try without a treadmill', 'Essayer sans tapis', 'Probar sin cinta', 'Ohne Laufband ausprobieren'],
    ['Desligar', 'Desconectar', 'Disconnect', 'Déconnecter', 'Desconectar', 'Trennen'],
    ['Quem vai pedalar?', '', 'Who’s riding?', 'Qui pédale ?', '¿Quién pedalea?', 'Wer fährt?'],
    ['Quem vai correr?', '', 'Who’s running?', 'Qui court ?', '¿Quién corre?', 'Wer läuft?'],
    ['Quem vai caminhar?', '', 'Who’s walking?', 'Qui marche ?', '¿Quién camina?', 'Wer geht?'],
    ['Definições do perfil', 'Configurações do perfil', 'Profile settings', 'Réglages du profil', 'Ajustes del perfil', 'Profil-Einstellungen'],
    ['Eu', '', 'Me', 'Moi', 'Yo', 'Ich'],
    ['Novo', '', 'New', 'Nouveau', 'Nuevo', 'Neu'],
    ['Dificuldade das subidas', '', 'Climb difficulty', 'Difficulté des montées', 'Dificultad de las subidas', 'Schwierigkeit der Anstiege'],
    ['# % = a inclinação real. Com menos, as subidas custam menos.', '# % = a inclinação real. Com menos, as subidas ficam mais leves.', '#% = the real gradient. Lower values make climbs easier.', '# % = la pente réelle. Avec moins, les montées sont plus faciles.', '# % = la pendiente real. Con menos, las subidas cuestan menos.', '# % = die echte Steigung. Mit weniger werden Anstiege leichter.'],
    ['# % = a inclinação real da estrada. A passadeira nunca desce abaixo de # %.', '# % = a inclinação real da estrada. A esteira nunca desce abaixo de # %.', '#% = the real gradient of the road. The treadmill never goes below #%.', '# % = la pente réelle de la route. Le tapis ne descend jamais sous # %.', '# % = la pendiente real de la carretera. La cinta nunca baja de # %.', '# % = die echte Steigung der Straße. Das Laufband geht nie unter # %.'],
    ['🛣️ Estrada', '', '🛣️ Road', '🛣️ Route', '🛣️ Carretera', '🛣️ Straße'],
    ['⛰️ BTT', '', '⛰️ MTB', '⛰️ VTT', '⛰️ BTT', '⛰️ MTB'],
    ['Escolhe um circuito', 'Escolha um circuito', 'Choose a route', 'Choisis un circuit', 'Elige un circuito', 'Wähle eine Strecke'],
    ['Escolhe um circuito.', 'Escolha um circuito.', 'Choose a route.', 'Choisis un circuit.', 'Elige un circuito.', 'Wähle eine Strecke.'],
    ['Distância da corrida', '', 'Run distance', 'Distance de la course', 'Distancia de la carrera', 'Laufdistanz'],
    ['Distância da caminhada', '', 'Walk distance', 'Distance de la marche', 'Distancia de la caminata', 'Gehdistanz'],
    ['Sem fim', '', 'Endless', 'Sans fin', 'Sin fin', 'Endlos'],
    ['sem fim', '', 'endless', 'sans fin', 'sin fin', 'endlos'],
    ['Língua', 'Idioma', 'Language', 'Langue', 'Idioma', 'Sprache'],
    ['Política de privacidade', '', 'Privacy policy', 'Politique de confidentialité', 'Política de privacidad', 'Datenschutzerklärung'],
    // ----- circuitos -----
    ['Fácil', '', 'Easy', 'Facile', 'Fácil', 'Leicht'],
    ['Média', '', 'Medium', 'Moyenne', 'Media', 'Mittel'],
    ['Difícil', '', 'Hard', 'Difficile', 'Difícil', 'Schwer'],
    ['Muito difícil', '', 'Very hard', 'Très difficile', 'Muy difícil', 'Sehr schwer'],
    ['Livre', '', 'Free', 'Libre', 'Libre', 'Frei'],
    ['Planície Alentejana', '', 'Alentejo Plains', 'Plaine de l’Alentejo', 'Llanura del Alentejo', 'Alentejo-Ebene'],
    ['Évora a Monsaraz', '', 'Évora to Monsaraz', 'D’Évora à Monsaraz', 'De Évora a Monsaraz', 'Évora nach Monsaraz'],
    ['Duas voltas longas entre searas douradas e sobreiros. Fácil, mas comprido.', '', 'Two long laps between golden wheat fields and cork oaks. Easy, but long.', 'Deux longs tours entre blés dorés et chênes-lièges. Facile, mais long.', 'Dos vueltas largas entre trigales dorados y alcornoques. Fácil, pero largo.', 'Zwei lange Runden zwischen goldenen Feldern und Korkeichen. Leicht, aber lang.'],
    ['Marginal de Lisboa a Cascais', '', 'Lisbon to Cascais Coast Road', 'Route côtière de Lisbonne à Cascais', 'Costa de Lisboa a Cascais', 'Küstenstraße Lissabon–Cascais'],
    ['Lisboa', '', 'Lisbon', 'Lisbonne', 'Lisboa', 'Lissabon'],
    ['Ida e volta junto ao mar, plano para rolar depressa.', '', 'Out and back along the sea, flat for fast riding.', 'Aller-retour en bord de mer, plat pour rouler vite.', 'Ida y vuelta junto al mar, llano para rodar rápido.', 'Hin und zurück am Meer entlang, flach und schnell.'],
    ['Costa Vicentina', '', 'Vicentine Coast', 'Côte Vicentine', 'Costa Vicentina', 'Costa Vicentina'],
    ['Falésias sobre o Atlântico, com um sobe e desce suave.', '', 'Cliffs above the Atlantic, gently rolling.', 'Falaises au-dessus de l’Atlantique, avec de douces ondulations.', 'Acantilados sobre el Atlántico, con un sube y baja suave.', 'Klippen über dem Atlantik, sanft auf und ab.'],
    ['Lagoa das Sete Cidades', '', 'Sete Cidades Lake', 'Lac de Sete Cidades', 'Laguna de Sete Cidades', 'See von Sete Cidades'],
    ['São Miguel, Açores', '', 'São Miguel, Azores', 'São Miguel, Açores', 'São Miguel, Azores', 'São Miguel, Azoren'],
    ['Ao longo da costa, subida à Vista do Rei e descida pelas lagoas Azul e Verde.', '', 'Along the coast, up to Vista do Rei and down past the Blue and Green lakes.', 'Le long de la côte, montée à Vista do Rei et descente par les lacs Bleu et Vert.', 'A lo largo de la costa, subida a Vista do Rei y bajada por las lagunas Azul y Verde.', 'An der Küste entlang, hinauf zur Vista do Rei und hinab an den blauen und grünen Seen.'],
    ['Volta ao Faial', '', 'Tour of Faial', 'Tour de Faial', 'Vuelta a Faial', 'Faial-Rundfahrt'],
    ['Faial, Açores', '', 'Faial, Azores', 'Faial, Açores', 'Faial, Azores', 'Faial, Azoren'],
    ['Sobe e desce constante à beira-mar, com vista para o Pico.', '', 'Constantly rolling by the sea, with a view of Pico.', 'Montées et descentes en bord de mer, avec vue sur le Pico.', 'Sube y baja constante junto al mar, con vistas al Pico.', 'Ständiges Auf und Ab am Meer, mit Blick auf den Pico.'],
    ['Rampas curtas', '', 'Short Ramps', 'Rampes courtes', 'Rampas cortas', 'Kurze Rampen'],
    ['Treino no campo', '', 'Countryside training', 'Entraînement à la campagne', 'Entrenamiento en el campo', 'Training auf dem Land'],
    ['# voltas a um circuito com # rampas curtas de # a # % e descidas para recuperar entre elas.', '', '# laps of a loop with # short ramps of # to #% and descents to recover in between.', '# tours d’un circuit avec # courtes rampes de # à # % et des descentes pour récupérer entre elles.', '# vueltas a un circuito con # rampas cortas del # al # % y bajadas para recuperar entre ellas.', '# Runden auf einer Schleife mit # kurzen Rampen von # bis # % und Abfahrten zur Erholung dazwischen.'],
    ['Ribeira do Porto', '', 'Porto Riverside', 'Ribeira de Porto', 'Ribeira de Oporto', 'Ribeira von Porto'],
    ['Porto', '', 'Porto', 'Porto', 'Oporto', 'Porto'],
    ['Pelo cais da Ribeira, por baixo da ponte de ferro, e depois a subir pelas ruas de azulejo até à Sé.', 'Pelo cais da Ribeira, por baixo da ponte de ferro, e depois subindo pelas ruas de azulejo até a Sé.', 'Along the Ribeira quay, under the iron bridge, then up the tiled streets to the cathedral.', 'Le long du quai de la Ribeira, sous le pont de fer, puis en montée par les rues d’azulejos jusqu’à la cathédrale.', 'Por el muelle de la Ribeira, bajo el puente de hierro, y después subiendo por las calles de azulejos hasta la catedral.', 'Am Ribeira-Kai entlang, unter der Eisenbrücke hindurch, dann durch die gekachelten Gassen hinauf zur Kathedrale.'],
    ['Viana do Castelo: do Lima a Santa Luzia', '', 'Viana do Castelo: from the Lima to Santa Luzia', 'Viana do Castelo : du Lima à Santa Luzia', 'Viana do Castelo: del Lima a Santa Luzia', 'Viana do Castelo: vom Lima nach Santa Luzia'],
    ['Viana do Castelo', '', 'Viana do Castelo', 'Viana do Castelo', 'Viana do Castelo', 'Viana do Castelo'],
    ['Réplica das ruas reais de Viana: da ponte Eiffel à Praça da República, o Gil Eannes, a costa até Montedor, a subida ao monte e a descida pela basílica de Santa Luzia.', '', 'A replica of Viana’s real streets: from the Eiffel bridge to Praça da República, the Gil Eannes ship, the coast to Montedor, the climb up the hill and the descent past the Santa Luzia basilica.', 'Réplique des vraies rues de Viana : du pont Eiffel à la Praça da República, le navire Gil Eannes, la côte jusqu’à Montedor, la montée de la colline et la descente par la basilique de Santa Luzia.', 'Réplica de las calles reales de Viana: del puente Eiffel a la Praça da República, el buque Gil Eannes, la costa hasta Montedor, la subida al monte y la bajada por la basílica de Santa Luzia.', 'Nachbau der echten Straßen von Viana: von der Eiffel-Brücke zur Praça da República, das Schiff Gil Eannes, die Küste bis Montedor, der Anstieg auf den Berg und die Abfahrt an der Basilika Santa Luzia vorbei.'],
    ['Baixa de Lisboa', '', 'Downtown Lisbon', 'Baixa de Lisbonne', 'Baixa de Lisboa', 'Lissabonner Baixa'],
    ['Da Praça do Comércio pelo arco da Rua Augusta, entre prédios pombalinos, com uma subida ao Chiado.', '', 'From Praça do Comércio through the Rua Augusta arch, between Pombaline buildings, with a climb to Chiado.', 'De la Praça do Comércio par l’arc de la Rua Augusta, entre les immeubles pombalins, avec une montée au Chiado.', 'Desde la Praça do Comércio por el arco de la Rua Augusta, entre edificios pombalinos, con una subida al Chiado.', 'Von der Praça do Comércio durch den Bogen der Rua Augusta, zwischen pombalinischen Häusern, mit einem Anstieg zum Chiado.'],
    ['Vale do Douro', '', 'Douro Valley', 'Vallée du Douro', 'Valle del Duero', 'Douro-Tal'],
    ['Junto ao rio e depois a subir pelos socalcos das vinhas.', 'Junto ao rio e depois subindo pelos socalcos das vinhas.', 'Along the river, then up through the vineyard terraces.', 'Le long du fleuve, puis en montée à travers les terrasses de vignes.', 'Junto al río y después subiendo por las terrazas de viñas.', 'Am Fluss entlang, dann hinauf durch die Weinterrassen.'],
    ['Trilhos da Serra da Lousã', '', 'Serra da Lousã Trails', 'Sentiers de la Serra da Lousã', 'Senderos de la Sierra de Lousã', 'Trails der Serra da Lousã'],
    ['Lousã · BTT', '', 'Lousã · MTB', 'Lousã · VTT', 'Lousã · BTT', 'Lousã · MTB'],
    ['# voltas na serra: singletracks e estradões, pedra, raízes e gravilha, pontes de madeira sobre ribeiras e um troço junto à falésia.', '', '# laps in the hills: singletracks and fire roads, rocks, roots and gravel, wooden bridges over streams and a stretch along a cliff.', '# tours dans la montagne : singletracks et pistes, rochers, racines et gravier, ponts en bois sur les ruisseaux et un passage le long d’une falaise.', '# vueltas por la sierra: singletracks y pistas, piedra, raíces y grava, puentes de madera sobre arroyos y un tramo junto al acantilado.', '# Runden im Gebirge: Singletrails und Forstwege, Fels, Wurzeln und Schotter, Holzbrücken über Bäche und ein Stück an einer Felskante.'],
    ['Trilhos do Gerês', '', 'Gerês Trails', 'Sentiers du Gerês', 'Senderos de Gerês', 'Trails im Gerês'],
    ['Peneda-Gerês · BTT', '', 'Peneda-Gerês · MTB', 'Peneda-Gerês · VTT', 'Peneda-Gerês · BTT', 'Peneda-Gerês · MTB'],
    ['# voltas por carvalhais e granito, pela calçada romana da Geira, com ribeiras, pontes de madeira e um vau.', '# voltas por bosques de carvalho e granito, pela calçada romana da Geira, com ribeiras, pontes de madeira e uma travessia a vau.', '# laps through oak woods and granite, along the Roman Geira road, with streams, wooden bridges and a ford.', '# tours entre chênaies et granit, sur la voie romaine de la Geira, avec des ruisseaux, des ponts en bois et un gué.', '# vueltas entre robledales y granito, por la calzada romana de la Geira, con arroyos, puentes de madera y un vado.', '# Runden durch Eichenwälder und Granit, über die Römerstraße Geira, mit Bächen, Holzbrücken und einer Furt.'],
    ['Serra da Arrábida', '', 'Arrábida Hills', 'Serra da Arrábida', 'Sierra de Arrábida', 'Arrábida-Gebirge'],
    ['Setúbal · BTT', '', 'Setúbal · MTB', 'Setúbal · VTT', 'Setúbal · BTT', 'Setúbal · MTB'],
    ['# voltas por calcário e mato mediterrânico, com rampas secas e descidas de pedra sobre o mar.', '', '# laps over limestone and Mediterranean scrub, with dry ramps and rocky descents above the sea.', '# tours sur le calcaire et le maquis méditerranéen, avec des rampes sèches et des descentes caillouteuses au-dessus de la mer.', '# vueltas por caliza y matorral mediterráneo, con rampas secas y bajadas de piedra sobre el mar.', '# Runden über Kalkstein und Macchia, mit trockenen Rampen und steinigen Abfahrten über dem Meer.'],
    ['Montado Alentejano', '', 'Alentejo Cork Oak Woods', 'Montado de l’Alentejo', 'Dehesa alentejana', 'Korkeichenhaine im Alentejo'],
    ['Alentejo · BTT', '', 'Alentejo · MTB', 'Alentejo · VTT', 'Alentejo · BTT', 'Alentejo · MTB'],
    ['# voltas rápidas entre sobreiros, por estradões de terra vermelha, com vaus nos ribeiros.', '# voltas rápidas entre sobreiros, por estradas de terra vermelha, com travessias a vau nos riachos.', '# fast laps among cork oaks, on red-earth fire roads, with fords across the streams.', '# tours rapides entre les chênes-lièges, sur des pistes de terre rouge, avec des gués dans les ruisseaux.', '# vueltas rápidas entre alcornoques, por pistas de tierra roja, con vados en los arroyos.', '# schnelle Runden zwischen Korkeichen, auf Wegen aus roter Erde, mit Furten durch die Bäche.'],
    ['Levadas da Madeira', '', 'Madeira Levadas', 'Levadas de Madère', 'Levadas de Madeira', 'Levadas auf Madeira'],
    ['Madeira · BTT', '', 'Madeira · MTB', 'Madère · VTT', 'Madeira · BTT', 'Madeira · MTB'],
    ['# voltas ao lado das levadas, pela laurissilva e pelo nevoeiro, com raízes, pedra e pontes sobre as ribeiras.', '', '# laps beside the levadas, through the laurel forest and the fog, with roots, rocks and bridges over the streams.', '# tours le long des levadas, à travers la laurisylve et le brouillard, avec racines, rochers et ponts sur les ruisseaux.', '# vueltas junto a las levadas, por la laurisilva y la niebla, con raíces, piedra y puentes sobre los arroyos.', '# Runden entlang der Levadas, durch Lorbeerwald und Nebel, mit Wurzeln, Fels und Brücken über die Bäche.'],
    ['Serra de Sintra', '', 'Sintra Hills', 'Montagne de Sintra', 'Sierra de Sintra', 'Sintra-Gebirge'],
    ['# voltas pela floresta cerrada, com curvas apertadas junto ao Palácio da Pena.', '', '# laps through dense forest, with tight bends by Pena Palace.', '# tours dans la forêt dense, avec des virages serrés près du palais de Pena.', '# vueltas por el bosque cerrado, con curvas cerradas junto al Palacio da Pena.', '# Runden durch dichten Wald, mit engen Kurven am Pena-Palast.'],
    ['Covilhã à Torre', '', 'Covilhã to Torre', 'De Covilhã à Torre', 'De Covilhã a Torre', 'Covilhã zur Torre'],
    ['Sobe à Torre, a grande subida de Portugal continental (quase # m), e desce pela outra encosta.', '', 'Climb to Torre, the great climb of mainland Portugal (almost # m), and descend the other side.', 'Monte à Torre, la grande ascension du Portugal continental (près de # m), et descends par l’autre versant.', 'Sube a Torre, la gran subida del Portugal continental (casi # m), y baja por la otra ladera.', 'Hinauf zur Torre, dem großen Anstieg des portugiesischen Festlands (fast # m), und auf der anderen Seite hinab.'],
    ['Madeira', '', 'Madeira', 'Madère', 'Madeira', 'Madeira'],
    ['Rampas duras desde o Funchal até aos # m e descida vertiginosa. Só para pernas fortes!', '', 'Steep ramps from Funchal up to # m and a dizzying descent. For strong legs only!', 'Rampes dures de Funchal jusqu’à # m et descente vertigineuse. Pour jambes solides seulement !', 'Rampas duras desde Funchal hasta los # m y bajada vertiginosa. ¡Solo para piernas fuertes!', 'Harte Rampen von Funchal bis auf # m und eine rasante Abfahrt. Nur für starke Beine!'],
    ['Circuito surpresa', '', 'Surprise route', 'Circuit surprise', 'Circuito sorpresa', 'Überraschungsstrecke'],
    ['Gerado hoje', '', 'Generated today', 'Généré aujourd’hui', 'Generado hoy', 'Heute erzeugt'],
    ['Um percurso novo todos os dias, com subidas e descidas ao acaso.', '', 'A new route every day, with random climbs and descents.', 'Un nouveau parcours chaque jour, avec montées et descentes au hasard.', 'Un recorrido nuevo cada día, con subidas y bajadas al azar.', 'Jeden Tag eine neue Strecke, mit zufälligen Anstiegen und Abfahrten.'],
    ['Treino livre', '', 'Free ride', 'Entraînement libre', 'Entrenamiento libre', 'Freies Training'],
    ['Estrada infinita: escolhe tu a inclinação com os botões + e −.', 'Estrada infinita: escolha você a inclinação com os botões + e −.', 'Endless road: set the gradient yourself with the + and − buttons.', 'Route infinie : choisis toi-même la pente avec les boutons + et −.', 'Carretera infinita: elige tú la pendiente con los botones + y −.', 'Endlose Straße: Wähle die Steigung selbst mit den Tasten + und −.'],
    ['km (# voltas)', '', 'km (# laps)', 'km (# tours)', 'km (# vueltas)', 'km (# Runden)'],
    ['m a subir', 'm de subida', 'm of climbing', 'm de montée', 'm de subida', 'm Anstieg'],
    ['máx.', '', 'max', 'max.', 'máx.', 'max.'],
    ['Distância', '', 'Distance', 'Distance', 'Distancia', 'Distanz'],
    ['km de corrida', '', 'km run', 'km de course', 'km de carrera', 'km Lauf'],
    ['km de caminhada', '', 'km walk', 'km de marche', 'km de caminata', 'km Gehen'],
    ['km de', '', 'km', 'km de', 'km de', 'km'],
    ['Corrida', '', 'Run', 'Course', 'Carrera', 'Lauf'],
    ['Caminhada', '', 'Walk', 'Marche', 'Caminata', 'Gehen'],
    ['corrida', '', 'run', 'course', 'carrera', 'Lauf'],
    ['caminhada', '', 'walk', 'marche', 'caminata', 'Gehen'],
    // ----- histórico e perfil de potência -----
    ['Pedaladas feitas', '', 'Past rides', 'Sorties effectuées', 'Salidas hechas', 'Absolvierte Fahrten'],
    ['Treinos feitos', '', 'Past workouts', 'Entraînements effectués', 'Entrenamientos hechos', 'Absolvierte Trainings'],
    ['# pedaladas', '', '# rides', '# sorties', '# salidas', '# Fahrten'],
    ['# pedalada', '', '# ride', '# sortie', '# salida', '# Fahrt'],
    ['# treinos', '', '# workouts', '# entraînements', '# entrenamientos', '# Trainings'],
    ['# treino', '', '# workout', '# entraînement', '# entrenamiento', '# Training'],
    ['# kcal. Toca numa para ver as voltas.', '# kcal. Toque em uma para ver as voltas.', '# kcal. Tap one to see the laps.', '# kcal. Touche une sortie pour voir les tours.', '# kcal. Toca una para ver las vueltas.', '# kcal. Tippe auf eine, um die Runden zu sehen.'],
    ['Apagar todas', 'Excluir todas', 'Delete all', 'Tout supprimer', 'Borrar todas', 'Alle löschen'],
    ['Toca outra vez para apagar', 'Toque de novo para excluir', 'Tap again to delete', 'Touche encore pour supprimer', 'Toca otra vez para borrar', 'Zum Löschen erneut tippen'],
    ['Apagar esta pedalada', 'Excluir esta pedalada', 'Delete this ride', 'Supprimer cette sortie', 'Borrar esta salida', 'Diese Fahrt löschen'],
    ['Apagar esta corrida', 'Excluir esta corrida', 'Delete this run', 'Supprimer cette course', 'Borrar esta carrera', 'Diesen Lauf löschen'],
    ['Apagar esta caminhada', 'Excluir esta caminhada', 'Delete this walk', 'Supprimer cette marche', 'Borrar esta caminata', 'Dieses Gehen löschen'],
    ['O teu perfil de potência', 'Seu perfil de potência', 'Your power profile', 'Ton profil de puissance', 'Tu perfil de potencia', 'Dein Leistungsprofil'],
    ['Limiar (FTP)', '', 'Threshold (FTP)', 'Seuil (FTP)', 'Umbral (FTP)', 'Schwelle (FTP)'],
    ['watts', '', 'watts', 'watts', 'vatios', 'Watt'],
    ['Por quilo', '', 'Per kilo', 'Par kilo', 'Por kilo', 'Pro Kilo'],
    ['Melhor média de watts em cada duração.', '', 'Best average watts for each duration.', 'Meilleure moyenne de watts pour chaque durée.', 'Mejor media de vatios en cada duración.', 'Beste Durchschnittsleistung für jede Dauer.'],
    ['# min', '', '# min', '# min', '# min', '# Min.'],
    ['Recuperação', '', 'Recovery', 'Récupération', 'Recuperación', 'Erholung'],
    ['Resistência', '', 'Resistance', 'Résistance', 'Resistencia', 'Widerstand'],
    ['Ritmo', '', 'Pace', 'Allure', 'Ritmo', 'Tempo'],
    ['Limiar', '', 'Threshold', 'Seuil', 'Umbral', 'Schwelle'],
    ['VO# máx', '', 'VO# max', 'VO# max', 'VO# máx', 'VO# max'],
    ['Anaeróbico', '', 'Anaerobic', 'Anaérobie', 'Anaeróbico', 'Anaerob'],
    ['Endurance', '', 'Endurance', 'Endurance', 'Fondo', 'Ausdauer'],
    ['O limiar (FTP) é a potência que aguentas cerca de uma hora.', 'O limiar (FTP) é a potência que você aguenta por cerca de uma hora.', 'The threshold (FTP) is the power you can hold for about an hour.', 'Le seuil (FTP) est la puissance que tu tiens environ une heure.', 'El umbral (FTP) es la potencia que aguantas alrededor de una hora.', 'Die Schwelle (FTP) ist die Leistung, die du etwa eine Stunde halten kannst.'],
    ['Está calculado a partir do teu melhor esforço de # minutos, em # pedalada.', 'Foi calculado a partir do seu melhor esforço de # minutos, em # pedalada.', 'It is calculated from your best #-minute effort, over # ride.', 'Il est calculé à partir de ton meilleur effort de # minutes, sur # sortie.', 'Está calculado a partir de tu mejor esfuerzo de # minutos, en # salida.', 'Berechnet aus deiner besten #-Minuten-Leistung, aus # Fahrt.'],
    ['Está calculado a partir do teu melhor esforço de # minutos, em # pedaladas.', 'Foi calculado a partir do seu melhor esforço de # minutos, em # pedaladas.', 'It is calculated from your best #-minute effort, over # rides.', 'Il est calculé à partir de ton meilleur effort de # minutes, sur # sorties.', 'Está calculado a partir de tu mejor esfuerzo de # minutos, en # salidas.', 'Berechnet aus deiner besten #-Minuten-Leistung, aus # Fahrten.'],
    ['Pedala pelo menos # minutos seguidos para a app calcular o teu limiar (FTP).', 'Pedale pelo menos # minutos seguidos para o app calcular seu limiar (FTP).', 'Ride for at least # minutes in a row so the app can work out your threshold (FTP).', 'Pédale au moins # minutes d’affilée pour que l’appli calcule ton seuil (FTP).', 'Pedalea al menos # minutos seguidos para que la app calcule tu umbral (FTP).', 'Fahre mindestens # Minuten am Stück, damit die App deine Schwelle (FTP) berechnen kann.'],
    ['A tua bicicleta não envia watts, por isso são estimados pela cadência e pela resistência.', 'Sua bicicleta não envia watts, por isso são estimados pela cadência e pela resistência.', 'Your bike doesn’t send watts, so they are estimated from cadence and resistance.', 'Ton vélo n’envoie pas les watts ; ils sont donc estimés à partir de la cadence et de la résistance.', 'Tu bicicleta no envía vatios, así que se estiman por la cadencia y la resistencia.', 'Dein Rad sendet keine Wattwerte, daher werden sie aus Trittfrequenz und Widerstand geschätzt.'],
    // ----- treino -----
    ['A mostrar na TV', 'Mostrando na TV', 'Showing on the TV', 'Affiché sur la télé', 'Mostrando en la tele', 'Wird auf dem Fernseher gezeigt'],
    ['Circuito', '', 'Route', 'Circuit', 'Circuito', 'Strecke'],
    ['Põe a bicicleta no nível', 'Coloque a bicicleta no nível', 'Set the bike to level', 'Mets le vélo au niveau', 'Pon la bicicleta en el nivel', 'Stelle das Rad auf Stufe'],
    ['Põe a bicicleta no nível #', 'Coloque a bicicleta no nível #', 'Set the bike to level #', 'Mets le vélo au niveau #', 'Pon la bicicleta en el nivel #', 'Stelle das Rad auf Stufe #'],
    ['Põe a passadeira a', 'Coloque a esteira em', 'Set the treadmill to', 'Mets le tapis à', 'Pon la cinta al', 'Stelle das Laufband auf'],
    ['Pedala para começar!', 'Pedale para começar!', 'Pedal to start!', 'Pédale pour commencer !', '¡Pedalea para empezar!', 'Tritt in die Pedale, um zu starten!'],
    ['Põe a passadeira a andar para começar!', 'Ligue a esteira para começar!', 'Start the treadmill to begin!', 'Lance le tapis pour commencer !', '¡Pon la cinta en marcha para empezar!', 'Starte das Laufband, um zu beginnen!'],
    ['Liga a bicicleta para começar', 'Conecte a bicicleta para começar', 'Connect the bike to start', 'Connecte le vélo pour commencer', 'Conecta la bicicleta para empezar', 'Verbinde das Rad, um zu starten'],
    ['Liga a passadeira para começar', 'Conecte a esteira para começar', 'Connect the treadmill to start', 'Connecte le tapis pour commencer', 'Conecta la cinta para empezar', 'Verbinde das Laufband, um zu starten'],
    ['km/h na passadeira', 'km/h na esteira', 'km/h on the treadmill', 'km/h sur le tapis', 'km/h en la cinta', 'km/h auf dem Laufband'],
    ['Atrás', '', 'Behind', 'Derrière', 'Detrás', 'Von hinten'],
    ['Atrás, de longe', '', 'Behind, far', 'Derrière, de loin', 'Detrás, de lejos', 'Von hinten, weit'],
    ['Rente à estrada', '', 'Low to the road', 'Au ras de la route', 'A ras de carretera', 'Dicht über der Straße'],
    ['Guiador', 'Guidão', 'Handlebar', 'Guidon', 'Manillar', 'Lenker'],
    ['De lado', '', 'Side', 'De côté', 'De lado', 'Von der Seite'],
    ['Aérea', '', 'Aerial', 'Aérienne', 'Aérea', 'Luftbild'],
    ['De frente', '', 'Front', 'De face', 'De frente', 'Von vorn'],
    ['Câmara', 'Câmera', 'Camera', 'Caméra', 'Cámara', 'Kamera'],
    ['Painel completo', '', 'Full panel', 'Panneau complet', 'Panel completo', 'Volle Anzeige'],
    ['Painel mínimo', '', 'Minimal panel', 'Panneau minimal', 'Panel mínimo', 'Minimale Anzeige'],
    ['Sem painel', '', 'No panel', 'Sans panneau', 'Sin panel', 'Ohne Anzeige'],
    ['Painel', '', 'Panel', 'Panneau', 'Panel', 'Anzeige'],
    ['Meta do treino', '', 'Workout goal', "Objectif de l'entraînement", 'Meta del entrenamiento', 'Trainingsziel'],
    ['Circuito completo', '', 'Full circuit', 'Circuit complet', 'Circuito completo', 'Ganze Strecke'],
    ['# km de #', '', '# km of #', '# km sur #', '# km de #', '# km von #'],
    ['Meta! 🏁 Podes continuar a pedalar ou carregar em Terminar.', 'Meta! 🏁 Você pode continuar pedalando ou tocar em Terminar.', 'Finish! 🏁 You can keep riding or tap Finish.', "Arrivée ! 🏁 Tu peux continuer à pédaler ou toucher Terminer.", '¡Meta! 🏁 Puedes seguir pedaleando o tocar Terminar.', 'Ziel! 🏁 Du kannst weiterfahren oder auf Beenden tippen.'],
    ['Chamar a equipa', '', 'Call the team', "Appeler l'équipe", 'Llamar al equipo', 'Team rufen'],
    ['Dispensar a equipa', '', 'Dismiss the team', "Renvoyer l'équipe", 'Despedir al equipo', 'Team entlassen'],
    ['Equipa', '', 'Team', 'Équipe', 'Equipo', 'Team'],
    ['A equipa vem a caminho', '', 'The team is on its way', "L'équipe arrive", 'El equipo está en camino', 'Das Team ist unterwegs'],
    ['Seguem ao teu ritmo e vão puxando conforme respondes.', 'Seguem no seu ritmo e vão puxando conforme você responde.', 'They ride at your pace and push harder as you respond.', 'Ils suivent ton rythme et accélèrent selon ta réponse.', 'Van a tu ritmo y aprietan según respondes.', 'Sie fahren in deinem Tempo und legen zu, wenn du mithältst.'],
    ['A equipa aperta o ritmo', '', 'The team picks up the pace', "L'équipe accélère", 'El equipo aprieta el ritmo', 'Das Team zieht das Tempo an'],
    ['A equipa abranda para te esperar', 'A equipa diminui para te esperar', 'The team eases off to wait for you', "L'équipe ralentit pour t'attendre", 'El equipo afloja para esperarte', 'Das Team wird langsamer und wartet auf dich'],
    ['Ritmo da equipa igual ao teu', 'Ritmo da equipa igual ao seu', 'Team pace equal to yours', "Rythme de l'équipe égal au tien", 'Ritmo del equipo igual al tuyo', 'Teamtempo gleich deinem'],
    ['Ritmo da equipa: # % acima do teu', 'Ritmo da equipa: # % acima do seu', 'Team pace: #% above yours', "Rythme de l'équipe : # % au-dessus du tien", 'Ritmo del equipo: # % por encima del tuyo', 'Teamtempo: # % über deinem'],
    ['Ritmo da equipa: # % abaixo do teu', 'Ritmo da equipa: # % abaixo do seu', 'Team pace: #% below yours', "Rythme de l'équipe : # % en dessous du tien", 'Ritmo del equipo: # % por debajo del tuyo', 'Teamtempo: # % unter deinem'],
    ['Mudar a câmara', 'Mudar a câmera', 'Change camera', 'Changer de caméra', 'Cambiar la cámara', 'Kamera wechseln'],
    ['Som', '', 'Sound', 'Son', 'Sonido', 'Ton'],
    ['Sem som', '', 'Muted', 'Sans son', 'Sin sonido', 'Ton aus'],
    ['Voltas', '', 'Laps', 'Tours', 'Vueltas', 'Runden'],
    ['Pausa', '', 'Pause', 'Pause', 'Pausa', 'Pause'],
    ['Continuar', '', 'Resume', 'Reprendre', 'Continuar', 'Weiter'],
    ['Terminar', '', 'Finish', 'Terminer', 'Terminar', 'Beenden'],
    ['Terminar o treino?', '', 'Finish the workout?', "Terminer l'entraînement ?", '¿Terminar el entrenamiento?', 'Training beenden?'],
    ['O treino fica guardado no histórico até onde chegaste.', 'O treino fica salvo no histórico até onde você chegou.', 'The workout is saved to your history up to where you got.', "L'entraînement est enregistré dans l'historique jusqu'où tu es arrivé.", 'El entrenamiento se guarda en el historial hasta donde llegaste.', 'Das Training wird bis zu deinem Stand im Verlauf gespeichert.'],
    ['Continuar a treinar', '', 'Keep training', "Continuer l'entraînement", 'Seguir entrenando', 'Weiter trainieren'],
    ['Velocidade', '', 'Speed', 'Vitesse', 'Velocidad', 'Tempo'],
    ['Potência', '', 'Power', 'Puissance', 'Potencia', 'Leistung'],
    ['Cadência', '', 'Cadence', 'Cadence', 'Cadencia', 'Trittfrequenz'],
    ['Pulsação', 'Batimentos', 'Heart rate', 'Pouls', 'Pulso', 'Puls'],
    ['Calorias', '', 'Calories', 'Calories', 'Calorías', 'Kalorien'],
    ['Tempo', '', 'Time', 'Temps', 'Tiempo', 'Zeit'],
    ['Subida', '', 'Climb', 'Montée', 'Subida', 'Anstieg'],
    ['Inclinação', '', 'Gradient', 'Pente', 'Pendiente', 'Steigung'],
    ['Passadeira', 'Esteira', 'Treadmill', 'Tapis', 'Cinta', 'Laufband'],
    ['Ritmo médio', '', 'Avg pace', 'Allure moy.', 'Ritmo medio', 'Ø Tempo'],
    ['plano', '', 'flat', 'plat', 'llano', 'flach'],
    ['a subir', 'subindo', 'uphill', 'en montée', 'subiendo', 'bergauf'],
    ['a descer', 'descendo', 'downhill', 'en descente', 'bajando', 'bergab'],
    ['nível', '', 'level', 'niveau', 'nivel', 'Stufe'],
    ['nível pedido', 'nível pedido', 'level set', 'niveau demandé', 'nivel pedido', 'Stufe gesetzt'],
    ['nível sugerido', '', 'suggested level', 'niveau conseillé', 'nivel sugerido', 'Stufe empfohlen'],
    ['% enviado', '', '% sent', '% envoyé', '% enviado', '% gesendet'],
    ['inclinação', '', 'incline', 'inclinaison', 'inclinación', 'Neigung'],
    ['W (estimada)', '', 'W (estimated)', 'W (estimée)', 'W (estimada)', 'W (geschätzt)'],
    ['de # km', '', 'of # km', 'sur # km', 'de # km', 'von # km'],
    ['faltam # km', '', '# km to go', 'encore # km', 'faltan # km', 'noch # km'],
    ['Volta # de #', '', 'Lap # of #', 'Tour # sur #', 'Vuelta # de #', 'Runde # von #'],
    ['Volta # (extra)', '', 'Lap # (extra)', 'Tour # (bonus)', 'Vuelta # (extra)', 'Runde # (Zugabe)'],
    ['Volta # feita', '', 'Lap # done', 'Tour # terminé', 'Vuelta # hecha', 'Runde # geschafft'],
    ['Parcial # feita', '', 'Split # done', 'Partiel # terminé', 'Parcial # hecho', 'Abschnitt # geschafft'],
    ['Km # feito', '', 'Km # done', 'Km # terminé', 'Km # hecho', 'Km # geschafft'],
    ['Circuito completo! 🏁 Podes continuar a dar voltas ou carregar em Terminar.', 'Circuito completo! 🏁 Você pode continuar dando voltas ou tocar em Terminar.', 'Route complete! 🏁 You can keep lapping or tap Finish.', 'Circuit terminé ! 🏁 Tu peux continuer à tourner ou toucher Terminer.', '¡Circuito completo! 🏁 Puedes seguir dando vueltas o tocar Terminar.', 'Strecke geschafft! 🏁 Du kannst weiterfahren oder auf Beenden tippen.'],
    ['Meta! 🏁 Podes continuar a correr ou carregar em Terminar.', 'Meta! 🏁 Você pode continuar correndo ou tocar em Terminar.', 'Goal reached! 🏁 You can keep running or tap Finish.', 'Objectif atteint ! 🏁 Tu peux continuer à courir ou toucher Terminer.', '¡Meta! 🏁 Puedes seguir corriendo o tocar Terminar.', 'Ziel erreicht! 🏁 Du kannst weiterlaufen oder auf Beenden tippen.'],
    ['Meta! 🏁 Podes continuar a caminhar ou carregar em Terminar.', 'Meta! 🏁 Você pode continuar caminhando ou tocar em Terminar.', 'Goal reached! 🏁 You can keep walking or tap Finish.', 'Objectif atteint ! 🏁 Tu peux continuer à marcher ou toucher Terminer.', '¡Meta! 🏁 Puedes seguir caminando o tocar Terminar.', 'Ziel erreicht! 🏁 Du kannst weitergehen oder auf Beenden tippen.'],
    ['Em pausa. Carrega «Terminar» para sair do circuito.', 'Em pausa. Toque em «Terminar» para sair do circuito.', 'Paused. Tap “Finish” to leave the route.', 'En pause. Touche « Terminer » pour quitter le circuit.', 'En pausa. Toca «Terminar» para salir del circuito.', 'Pausiert. Tippe auf „Beenden“, um die Strecke zu verlassen.'],
    ['Em pausa', '', 'Paused', 'En pause', 'En pausa', 'Pausiert'],
    ['Volta guardada', 'Volta salva', 'Lap saved', 'Tour enregistré', 'Vuelta guardada', 'Runde gespeichert'],
    ['Corrida guardada', 'Corrida salva', 'Run saved', 'Course enregistrée', 'Carrera guardada', 'Lauf gespeichert'],
    ['Caminhada guardada', 'Caminhada salva', 'Walk saved', 'Marche enregistrée', 'Caminata guardada', 'Gehen gespeichert'],
    ['Sem bicicleta ligada: a usar a bicicleta de demonstração.', 'Sem bicicleta conectada: usando a bicicleta de demonstração.', 'No bike connected: using the demo bike.', 'Aucun vélo connecté : utilisation du vélo de démonstration.', 'Sin bicicleta conectada: usando la bicicleta de demostración.', 'Kein Rad verbunden: Das Demo-Rad wird verwendet.'],
    ['Sem passadeira ligada: a usar a passadeira de demonstração.', 'Sem esteira conectada: usando a esteira de demonstração.', 'No treadmill connected: using the demo treadmill.', 'Aucun tapis connecté : utilisation du tapis de démonstration.', 'Sin cinta conectada: usando la cinta de demostración.', 'Kein Laufband verbunden: Das Demo-Laufband wird verwendet.'],
    // ----- voltas e fim -----
    ['Voltas desta pedalada', '', 'Laps of this ride', 'Tours de cette sortie', 'Vueltas de esta salida', 'Runden dieser Fahrt'],
    ['Quilómetros desta corrida', 'Quilômetros desta corrida', 'Kilometres of this run', 'Kilomètres de cette course', 'Kilómetros de esta carrera', 'Kilometer dieses Laufs'],
    ['Quilómetros desta caminhada', 'Quilômetros desta caminhada', 'Kilometres of this walk', 'Kilomètres de cette marche', 'Kilómetros de esta caminata', 'Kilometer dieses Gehens'],
    ['Ainda não há voltas registadas.', 'Ainda não há voltas registradas.', 'No laps recorded yet.', 'Aucun tour enregistré pour l’instant.', 'Todavía no hay vueltas registradas.', 'Noch keine Runden aufgezeichnet.'],
    ['Volta', '', 'Lap', 'Tour', 'Vuelta', 'Runde'],
    ['Km', '', 'Km', 'Km', 'Km', 'Km'],
    ['subida', '', 'climb', 'montée', 'subida', 'Anstieg'],
    ['tempo', '', 'time', 'temps', 'tiempo', 'Zeit'],
    ['média', '', 'avg', 'moy.', 'media', 'Ø'],
    ['Total', '', 'Total', 'Total', 'Total', 'Gesamt'],
    ['# (a meio)', '# (em andamento)', '# (in progress)', '# (en cours)', '# (a medias)', '# (läuft)'],
    ['# bpm de média', '', '# bpm average', '# bpm en moyenne', '# bpm de media', '# bpm im Schnitt'],
    ['# km em #', '', '# km in #', '# km en #', '# km en #', '# km in #'],
    ['sem pulsação (a bicicleta não a está a enviar)', 'sem batimentos (a bicicleta não está enviando)', 'no heart rate (the bike isn’t sending it)', 'pas de pouls (le vélo ne l’envoie pas)', 'sin pulso (la bicicleta no lo envía)', 'kein Puls (das Rad sendet ihn nicht)'],
    ['sem pulsação (a passadeira não a está a enviar)', 'sem batimentos (a esteira não está enviando)', 'no heart rate (the treadmill isn’t sending it)', 'pas de pouls (le tapis ne l’envoie pas)', 'sin pulso (la cinta no lo envía)', 'kein Puls (das Laufband sendet ihn nicht)'],
    ['Circuito terminado!', '', 'Route finished!', 'Circuit terminé !', '¡Circuito terminado!', 'Strecke beendet!'],
    ['Corrida terminada!', '', 'Run finished!', 'Course terminée !', '¡Carrera terminada!', 'Lauf beendet!'],
    ['Caminhada terminada!', '', 'Walk finished!', 'Marche terminée !', '¡Caminata terminada!', 'Gehen beendet!'],
    ['Velocidade média', '', 'Average speed', 'Vitesse moyenne', 'Velocidad media', 'Durchschnittstempo'],
    ['Potência média', '', 'Average power', 'Puissance moyenne', 'Potencia media', 'Durchschnittsleistung'],
    ['Cadência média', '', 'Average cadence', 'Cadence moyenne', 'Cadencia media', 'Ø Trittfrequenz'],
    ['Pulsação média', 'Batimentos médios', 'Average heart rate', 'Pouls moyen', 'Pulso medio', 'Durchschnittspuls'],
    ['Voltar aos circuitos', '', 'Back to routes', 'Retour aux circuits', 'Volver a los circuitos', 'Zurück zu den Strecken'],
    // ----- perfis -----
    ['Ciclista', '', 'Cyclist', 'Cycliste', 'Ciclista', 'Radfahrer'],
    ['Corredor', '', 'Runner', 'Coureur', 'Corredor', 'Läufer'],
    ['Figura', '', 'Figure', 'Personnage', 'Figura', 'Figur'],
    ['Homem', '', 'Man', 'Homme', 'Hombre', 'Mann'],
    ['Mulher', '', 'Woman', 'Femme', 'Mujer', 'Frau'],
    ['Menino', '', 'Boy', 'Garçon', 'Niño', 'Junge'],
    ['Menina', '', 'Girl', 'Fille', 'Niña', 'Mädchen'],
    ['Camisola', 'Camisa', 'Jersey', 'Maillot', 'Maillot', 'Trikot'],
    ['Pele', '', 'Skin', 'Peau', 'Piel', 'Haut'],
    ['Cabelo', '', 'Hair', 'Cheveux', 'Pelo', 'Haare'],
    ['O teu peso', 'Seu peso', 'Your weight', 'Ton poids', 'Tu peso', 'Dein Gewicht'],
    ['Serve para calcular a velocidade na estrada virtual e as calorias.', '', 'Used to work out your speed on the virtual road and your calories.', 'Sert à calculer la vitesse sur la route virtuelle et les calories.', 'Sirve para calcular la velocidad en la carretera virtual y las calorías.', 'Dient zur Berechnung von Tempo auf der virtuellen Straße und Kalorien.'],
    ['Cada perfil guarda o seu ciclista, o histórico, o peso e o perfil de potência.', 'Cada perfil guarda seu ciclista, o histórico, o peso e o perfil de potência.', 'Each profile keeps its own cyclist, history, weight and power profile.', 'Chaque profil garde son cycliste, son historique, son poids et son profil de puissance.', 'Cada perfil guarda su ciclista, el historial, el peso y el perfil de potencia.', 'Jedes Profil speichert eigenen Radfahrer, Verlauf, Gewicht und Leistungsprofil.'],
    ['Apagar perfil', 'Excluir perfil', 'Delete profile', 'Supprimer le profil', 'Borrar perfil', 'Profil löschen'],
    ['Mudar o nome', '', 'Rename', 'Renommer', 'Cambiar el nombre', 'Umbenennen'],
    ['Fechar', '', 'Close', 'Fermer', 'Cerrar', 'Schließen'],
    ['Novo perfil', '', 'New profile', 'Nouveau profil', 'Nuevo perfil', 'Neues Profil'],
    ['Cancelar', '', 'Cancel', 'Annuler', 'Cancelar', 'Abbrechen'],
    ['Guardar', 'Salvar', 'Save', 'Enregistrer', 'Guardar', 'Speichern'],
    ['Nome', '', 'Name', 'Nom', 'Nombre', 'Name'],
    // ----- ligação -----
    ['À procura…', 'Procurando…', 'Searching…', 'Recherche…', 'Buscando…', 'Suche…'],
    ['À procura de bicicletas…', 'Procurando bicicletas…', 'Looking for bikes…', 'Recherche de vélos…', 'Buscando bicicletas…', 'Suche nach Rädern…'],
    ['À procura de passadeiras…', 'Procurando esteiras…', 'Looking for treadmills…', 'Recherche de tapis…', 'Buscando cintas…', 'Suche nach Laufbändern…'],
    ['Pedala um pouco para a bicicleta acordar. Só aparecem bicicletas e rolos de treino.', 'Pedale um pouco para a bicicleta acordar. Só aparecem bicicletas e rolos de treino.', 'Pedal a little to wake the bike up. Only bikes and trainers are listed.', 'Pédale un peu pour réveiller le vélo. Seuls les vélos et home-trainers apparaissent.', 'Pedalea un poco para despertar la bicicleta. Solo aparecen bicicletas y rodillos.', 'Tritt kurz in die Pedale, um das Rad aufzuwecken. Es erscheinen nur Räder und Rollentrainer.'],
    ['Liga a passadeira. Só aparecem passadeiras.', 'Ligue a esteira. Só aparecem esteiras.', 'Turn the treadmill on. Only treadmills are listed.', 'Allume le tapis. Seuls les tapis apparaissent.', 'Enciende la cinta. Solo aparecen cintas.', 'Schalte das Laufband ein. Es erscheinen nur Laufbänder.'],
    ['Não aparece? Mostrar tudo', '', 'Not listed? Show everything', 'Introuvable ? Tout afficher', '¿No aparece? Mostrar todo', 'Nicht dabei? Alles anzeigen'],
    ['Só bicicletas', '', 'Bikes only', 'Vélos seulement', 'Solo bicicletas', 'Nur Räder'],
    ['Só passadeiras', 'Só esteiras', 'Treadmills only', 'Tapis seulement', 'Solo cintas', 'Nur Laufbänder'],
    ['Ainda não encontrei nenhuma bicicleta. Pedala um pouco para ela acordar.', 'Ainda não encontrei nenhuma bicicleta. Pedale um pouco para ela acordar.', 'No bike found yet. Pedal a little to wake it up.', 'Aucun vélo trouvé pour l’instant. Pédale un peu pour le réveiller.', 'Todavía no he encontrado ninguna bicicleta. Pedalea un poco para despertarla.', 'Noch kein Rad gefunden. Tritt kurz in die Pedale, um es aufzuwecken.'],
    ['Ainda não encontrei nenhuma passadeira. Confirma que está ligada.', 'Ainda não encontrei nenhuma esteira. Confira se está ligada.', 'No treadmill found yet. Check that it is switched on.', 'Aucun tapis trouvé pour l’instant. Vérifie qu’il est allumé.', 'Todavía no he encontrado ninguna cinta. Comprueba que está encendida.', 'Noch kein Laufband gefunden. Prüfe, ob es eingeschaltet ist.'],
    ['BICICLETA', '', 'BIKE', 'VÉLO', 'BICICLETA', 'RAD'],
    ['PASSADEIRA', 'ESTEIRA', 'TREADMILL', 'TAPIS', 'CINTA', 'LAUFBAND'],
    ['Sem nome', '', 'No name', 'Sans nom', 'Sin nombre', 'Ohne Namen'],
    ['A preparar o percurso…', 'Preparando o percurso…', 'Preparing the route…', 'Préparation du parcours…', 'Preparando el recorrido…', 'Strecke wird vorbereitet…'],
    ['A preparar…', 'Preparando…', 'Getting ready…', 'Préparation…', 'Preparando…', 'Wird vorbereitet…'],
    ['A ligar…', 'Conectando…', 'Connecting…', 'Connexion…', 'Conectando…', 'Verbinde…'],
    ['Bicicleta de demonstração ligada.', 'Bicicleta de demonstração conectada.', 'Demo bike connected.', 'Vélo de démonstration connecté.', 'Bicicleta de demostración conectada.', 'Demo-Rad verbunden.'],
    ['Passadeira de demonstração ligada.', 'Esteira de demonstração conectada.', 'Demo treadmill connected.', 'Tapis de démonstration connecté.', 'Cinta de demostración conectada.', 'Demo-Laufband verbunden.'],
    ['Bicicleta ligada!', 'Bicicleta conectada!', 'Bike connected!', 'Vélo connecté !', '¡Bicicleta conectada!', 'Rad verbunden!'],
    ['Passadeira ligada!', 'Esteira conectada!', 'Treadmill connected!', 'Tapis connecté !', '¡Cinta conectada!', 'Laufband verbunden!'],
    ['A app comanda a resistência a partir da inclinação da estrada.', 'O app comanda a resistência a partir da inclinação da estrada.', 'The app controls the resistance from the gradient of the road.', 'L’appli règle la résistance selon la pente de la route.', 'La app controla la resistencia según la pendiente de la carretera.', 'Die App steuert den Widerstand nach der Steigung der Straße.'],
    ['A app comanda o nível de resistência da bicicleta.', 'O app comanda o nível de resistência da bicicleta.', 'The app controls the bike’s resistance level.', 'L’appli règle le niveau de résistance du vélo.', 'La app controla el nivel de resistencia de la bicicleta.', 'Die App steuert die Widerstandsstufe des Rads.'],
    ['Esta bicicleta não deixa a app mudar a resistência: muda tu no painel quando a app pedir.', 'Esta bicicleta não deixa o app mudar a resistência: mude você no painel quando o app pedir.', 'This bike doesn’t let the app change the resistance: change it on the console when the app asks.', 'Ce vélo ne laisse pas l’appli changer la résistance : change-la sur la console quand l’appli le demande.', 'Esta bicicleta no deja que la app cambie la resistencia: cámbiala tú en el panel cuando la app lo pida.', 'Dieses Rad lässt die App den Widerstand nicht ändern: Stelle ihn am Display ein, wenn die App darum bittet.'],
    ['A app muda a inclinação da passadeira a seguir a estrada.', 'O app muda a inclinação da esteira acompanhando a estrada.', 'The app changes the treadmill incline to follow the road.', 'L’appli règle l’inclinaison du tapis selon la route.', 'La app cambia la inclinación de la cinta siguiendo la carretera.', 'Die App passt die Neigung des Laufbands der Straße an.'],
    ['A velocidade és sempre tu que escolhes na passadeira.', 'A velocidade é sempre você que escolhe na esteira.', 'You always choose the speed on the treadmill yourself.', 'La vitesse, c’est toujours toi qui la choisis sur le tapis.', 'La velocidad siempre la eliges tú en la cinta.', 'Das Tempo wählst immer du selbst am Laufband.'],
    ['A app lê a velocidade da passadeira.', 'O app lê a velocidade da esteira.', 'The app reads the treadmill speed.', 'L’appli lit la vitesse du tapis.', 'La app lee la velocidad de la cinta.', 'Die App liest das Tempo des Laufbands.'],
    ['A inclinação, se quiseres, muda-la tu.', 'A inclinação, se quiser, mude você.', 'Change the incline yourself if you like.', 'L’inclinaison, si tu veux, c’est toi qui la changes.', 'La inclinación, si quieres, la cambias tú.', 'Die Neigung kannst du selbst ändern, wenn du magst.'],
    ['Esta passadeira não envia a velocidade: escolhe-a no ecrã com os botões + e −.', 'Esta esteira não envia a velocidade: escolha-a na tela com os botões + e −.', 'This treadmill doesn’t send its speed: set it on screen with the + and − buttons.', 'Ce tapis n’envoie pas sa vitesse : règle-la à l’écran avec les boutons + et −.', 'Esta cinta no envía la velocidad: elígela en la pantalla con los botones + y −.', 'Dieses Laufband sendet kein Tempo: Stelle es am Bildschirm mit + und − ein.'],
    ['Ligou, mas esta passadeira não usa o protocolo das apps de treino (FTMS).', 'Conectou, mas esta esteira não usa o protocolo dos apps de treino (FTMS).', 'Connected, but this treadmill doesn’t use the training-app protocol (FTMS).', 'Connecté, mais ce tapis n’utilise pas le protocole des applis d’entraînement (FTMS).', 'Conectada, pero esta cinta no usa el protocolo de las apps de entrenamiento (FTMS).', 'Verbunden, aber dieses Laufband nutzt nicht das Protokoll der Trainings-Apps (FTMS).'],
    ['Podes correr na mesma: escolhe a velocidade no ecrã com os botões + e −.', 'Você pode correr assim mesmo: escolha a velocidade na tela com os botões + e −.', 'You can still run: set the speed on screen with the + and − buttons.', 'Tu peux courir quand même : règle la vitesse à l’écran avec les boutons + et −.', 'Puedes correr igualmente: elige la velocidad en la pantalla con los botones + y −.', 'Du kannst trotzdem laufen: Stelle das Tempo am Bildschirm mit + und − ein.'],
    ['Ligou, mas esta bicicleta não usa o protocolo das apps de treino (FTMS).', 'Conectou, mas esta bicicleta não usa o protocolo dos apps de treino (FTMS).', 'Connected, but this bike doesn’t use the training-app protocol (FTMS).', 'Connecté, mais ce vélo n’utilise pas le protocole des applis d’entraînement (FTMS).', 'Conectada, pero esta bicicleta no usa el protocolo de las apps de entrenamiento (FTMS).', 'Verbunden, aber dieses Rad nutzt nicht das Protokoll der Trainings-Apps (FTMS).'],
    ['Bicicleta Domyos de demonstração ligada.', 'Bicicleta Domyos de demonstração conectada.', 'Demo Domyos bike connected.', 'Vélo Domyos de démonstration connecté.', 'Bicicleta Domyos de demostración conectada.', 'Domyos-Demorad verbunden.'],
    ['Ligou à Domyos, mas a consola não respondeu.', 'Conectou à Domyos, mas o console não respondeu.', 'Connected to the Domyos, but the console didn’t answer.', 'Connecté au Domyos, mais la console n’a pas répondu.', 'Conectada a la Domyos, pero la consola no respondió.', 'Mit dem Domyos verbunden, aber die Konsole antwortet nicht.'],
    ['Pedala e muda o nível no painel quando a app pedir; se não aparecer a cadência, desliga e volta a ligar.', 'Pedale e mude o nível no painel quando o app pedir; se a cadência não aparecer, desconecte e conecte de novo.', 'Pedal and change the level on the console when the app asks; if the cadence doesn’t show, disconnect and connect again.', 'Pédale et change le niveau sur la console quand l’appli le demande ; si la cadence n’apparaît pas, déconnecte et reconnecte.', 'Pedalea y cambia el nivel en la consola cuando la app lo pida; si no aparece la cadencia, desconecta y vuelve a conectar.', 'Tritt in die Pedale und stell die Stufe an der Konsole ein, wenn die App es verlangt; erscheint keine Trittfrequenz, trenne und verbinde neu.'],
    ['Domyos ligada!', 'Domyos conectada!', 'Domyos connected!', 'Domyos connecté !', '¡Domyos conectada!', 'Domyos verbunden!'],
    ['A app lê a cadência e o nível e muda a resistência sozinha.', 'O app lê a cadência e o nível e muda a resistência sozinho.', 'The app reads cadence and level and changes the resistance by itself.', 'L’appli lit la cadence et le niveau et règle la résistance toute seule.', 'La app lee la cadencia y el nivel y cambia la resistencia sola.', 'Die App liest Trittfrequenz und Stufe und stellt den Widerstand selbst ein.'],
    ['A potência é estimada a partir do nível e da cadência.', 'A potência é estimada a partir do nível e da cadência.', 'Power is estimated from the level and cadence.', 'La puissance est estimée à partir du niveau et de la cadence.', 'La potencia se estima a partir del nivel y la cadencia.', 'Die Leistung wird aus Stufe und Trittfrequenz geschätzt.'],
    ['Bicicleta com sensores de demonstração ligada.', 'Bicicleta com sensores de demonstração conectada.', 'Demo bike with sensors connected.', 'Vélo à capteurs de démonstration connecté.', 'Bicicleta con sensores de demostración conectada.', 'Demorad mit Sensoren verbunden.'],
    ['A app lê a potência e a cadência pelos sensores padrão do Bluetooth.', 'O app lê a potência e a cadência pelos sensores padrão do Bluetooth.', 'The app reads power and cadence through the standard Bluetooth sensors.', 'L’appli lit la puissance et la cadence via les capteurs Bluetooth standard.', 'La app lee la potencia y la cadencia con los sensores Bluetooth estándar.', 'Die App liest Leistung und Trittfrequenz über die Bluetooth-Standardsensoren.'],
    ['A app lê a cadência pelo sensor padrão do Bluetooth e estima a potência.', 'O app lê a cadência pelo sensor padrão do Bluetooth e estima a potência.', 'The app reads cadence through the standard Bluetooth sensor and estimates power.', 'L’appli lit la cadence via le capteur Bluetooth standard et estime la puissance.', 'La app lee la cadencia con el sensor Bluetooth estándar y estima la potencia.', 'Die App liest die Trittfrequenz über den Bluetooth-Standardsensor und schätzt die Leistung.'],
    ['Nenhuma bicicleta escolhida.', '', 'No bike selected.', 'Aucun vélo choisi.', 'Ninguna bicicleta elegida.', 'Kein Rad ausgewählt.'],
    ['Nenhuma passadeira escolhida.', 'Nenhuma esteira escolhida.', 'No treadmill selected.', 'Aucun tapis choisi.', 'Ninguna cinta elegida.', 'Kein Laufband ausgewählt.'],
    ['Se não apareceu na lista, carrega outra vez em «Ligar bicicleta» para ver todos os aparelhos.', 'Se não apareceu na lista, toque de novo em «Conectar bicicleta» para ver todos os aparelhos.', 'If it wasn’t listed, tap “Connect bike” again to see all devices.', 'S’il n’était pas dans la liste, touche encore « Connecter le vélo » pour voir tous les appareils.', 'Si no apareció en la lista, toca otra vez «Conectar bicicleta» para ver todos los aparatos.', 'Wenn es nicht in der Liste war, tippe erneut auf „Rad verbinden“, um alle Geräte zu sehen.'],
    ['Se não apareceu na lista, carrega outra vez em «Ligar passadeira» para ver todos os aparelhos.', 'Se não apareceu na lista, toque de novo em «Conectar esteira» para ver todos os aparelhos.', 'If it wasn’t listed, tap “Connect treadmill” again to see all devices.', 'S’il n’était pas dans la liste, touche encore « Connecter le tapis » pour voir tous les appareils.', 'Si no apareció en la lista, toca otra vez «Conectar cinta» para ver todos los aparatos.', 'Wenn es nicht in der Liste war, tippe erneut auf „Laufband verbinden“, um alle Geräte zu sehen.'],
    ['A bicicleta desligou-se.', 'A bicicleta se desconectou.', 'The bike disconnected.', 'Le vélo s’est déconnecté.', 'La bicicleta se ha desconectado.', 'Das Rad wurde getrennt.'],
    ['A passadeira desligou-se.', 'A esteira se desconectou.', 'The treadmill disconnected.', 'Le tapis s’est déconnecté.', 'La cinta se ha desconectado.', 'Das Laufband wurde getrennt.'],
    ['Este navegador não tem Bluetooth. Usa a app Android Pedalada ou o Chrome.', 'Este navegador não tem Bluetooth. Use o app Android Pedalada ou o Chrome.', 'This browser has no Bluetooth. Use the Pedalada Android app or Chrome.', 'Ce navigateur n’a pas le Bluetooth. Utilise l’appli Android Pedalada ou Chrome.', 'Este navegador no tiene Bluetooth. Usa la app Android Pedalada o Chrome.', 'Dieser Browser hat kein Bluetooth. Nutze die Android-App Pedalada oder Chrome.'],
    ['A ligação falhou.', 'A conexão falhou.', 'Connection failed.', 'La connexion a échoué.', 'La conexión ha fallado.', 'Verbindung fehlgeschlagen.'],
    ['A bicicleta não respondeu a tempo.', '', 'The bike didn’t answer in time.', 'Le vélo n’a pas répondu à temps.', 'La bicicleta no respondió a tiempo.', 'Das Rad hat nicht rechtzeitig geantwortet.'],
    ['A ligação caiu.', 'A conexão caiu.', 'The connection dropped.', 'La connexion a été perdue.', 'La conexión se ha perdido.', 'Die Verbindung ist abgebrochen.'],
    // ----- TV -----
    ['Escolher a TV', '', 'Choose the TV', 'Choisir la télé', 'Elegir la tele', 'Fernseher wählen'],
    ['Mostrar na TV', '', 'Show on TV', 'Afficher sur la télé', 'Mostrar en la tele', 'Auf dem Fernseher zeigen'],
    ['TV ligada', 'TV conectada', 'TV connected', 'Télé connectée', 'Tele conectada', 'Fernseher verbunden'],
    ['O Chromecast e o telemóvel têm de estar na mesma rede Wi-Fi.', 'O Chromecast e o celular precisam estar na mesma rede Wi-Fi.', 'The Chromecast and the phone must be on the same Wi-Fi network.', 'Le Chromecast et le téléphone doivent être sur le même réseau Wi-Fi.', 'El Chromecast y el móvil tienen que estar en la misma red wifi.', 'Chromecast und Handy müssen im selben WLAN sein.'],
    ['À procura de TVs…', 'Procurando TVs…', 'Looking for TVs…', 'Recherche de télés…', 'Buscando teles…', 'Suche nach Fernsehern…'],
    ['Não foi possível ligar à TV.', 'Não foi possível conectar à TV.', 'Couldn’t connect to the TV.', 'Impossible de se connecter à la télé.', 'No se pudo conectar a la tele.', 'Verbindung zum Fernseher nicht möglich.'],
    ['Ainda não apareceu nenhum Chromecast. Confirma que a TV está ligada e que o telemóvel está no mesmo Wi-Fi (sem VPN).', 'Ainda não apareceu nenhum Chromecast. Confira se a TV está ligada e se o celular está no mesmo Wi-Fi (sem VPN).', 'No Chromecast found yet. Check that the TV is on and the phone is on the same Wi-Fi (no VPN).', 'Aucun Chromecast trouvé pour l’instant. Vérifie que la télé est allumée et que le téléphone est sur le même Wi-Fi (sans VPN).', 'Todavía no ha aparecido ningún Chromecast. Comprueba que la tele está encendida y que el móvil está en la misma wifi (sin VPN).', 'Noch kein Chromecast gefunden. Prüfe, ob der Fernseher an ist und das Handy im selben WLAN (ohne VPN).'],
    ['Escolhe um circuito no telemóvel para começar.', 'Escolha um circuito no celular para começar.', 'Choose a route on your phone to start.', 'Choisis un circuit sur le téléphone pour commencer.', 'Elige un circuito en el móvil para empezar.', 'Wähle am Handy eine Strecke, um zu starten.'],
    // ----- versão completa -----
    ['Pedalada completa', '', 'Full Pedalada', 'Pedalada complète', 'Pedalada completa', 'Pedalada Vollversion'],
    ['Treinos grátis por usar: #. Ver a Pedalada completa', 'Treinos grátis restantes: #. Ver o Pedalada completo', 'Free workouts left: #. See the full Pedalada', 'Entraînements gratuits restants : #. Voir Pedalada complète', 'Entrenamientos gratis por usar: #. Ver Pedalada completa', 'Kostenlose Trainings übrig: #. Zur Vollversion'],
    ['Os treinos grátis acabaram. Desbloquear a Pedalada completa', 'Os treinos grátis acabaram. Desbloquear o Pedalada completo', 'No free workouts left. Unlock the full Pedalada', 'Les entraînements gratuits sont terminés. Débloquer Pedalada complète', 'Se acabaron los entrenamientos gratis. Desbloquear Pedalada completa', 'Die kostenlosen Trainings sind aufgebraucht. Vollversion freischalten'],
    ['Ainda tens treinos grátis: #. Depois disso, a Pedalada completa deixa-te continuar a treinar sem limites.', 'Você ainda tem treinos grátis: #. Depois disso, o Pedalada completo deixa você continuar treinando sem limites.', 'You still have free workouts: #. After that, the full Pedalada lets you keep training without limits.', 'Il te reste des entraînements gratuits : #. Ensuite, Pedalada complète te permet de continuer à t’entraîner sans limite.', 'Todavía tienes entrenamientos gratis: #. Después, Pedalada completa te deja seguir entrenando sin límites.', 'Du hast noch kostenlose Trainings: #. Danach kannst du mit der Vollversion ohne Limit weitertrainieren.'],
    ['Já fizeste os # treinos grátis. Desbloqueia a Pedalada completa para continuares a treinar sem limites.', 'Você já fez os # treinos grátis. Desbloqueie o Pedalada completo para continuar treinando sem limites.', 'You’ve used your # free workouts. Unlock the full Pedalada to keep training without limits.', 'Tu as fait tes # entraînements gratuits. Débloque Pedalada complète pour continuer à t’entraîner sans limite.', 'Ya has hecho los # entrenamientos gratis. Desbloquea Pedalada completa para seguir entrenando sin límites.', 'Du hast deine # kostenlosen Trainings gemacht. Schalte die Vollversion frei, um ohne Limit weiterzutrainieren.'],
    ['Paga-se uma só vez, sem assinatura. A compra fica na tua conta Google e vale para todos os perfis.', 'Paga-se uma vez só, sem assinatura. A compra fica na sua conta Google e vale para todos os perfis.', 'One payment, no subscription. The purchase stays on your Google account and covers every profile.', 'Un seul paiement, sans abonnement. L’achat reste sur ton compte Google et vaut pour tous les profils.', 'Se paga una sola vez, sin suscripción. La compra queda en tu cuenta de Google y vale para todos los perfiles.', 'Einmal zahlen, kein Abo. Der Kauf bleibt in deinem Google-Konto und gilt für alle Profile.'],
    ['Já comprei', '', 'I already bought it', 'J’ai déjà acheté', 'Ya la compré', 'Schon gekauft'],
    ['Agora não', '', 'Not now', 'Pas maintenant', 'Ahora no', 'Nicht jetzt'],
    ['Desbloquear', '', 'Unlock', 'Débloquer', 'Desbloquear', 'Freischalten'],
    ['Não foi possível falar com a Google Play. Confirma a ligação à internet.', 'Não foi possível falar com o Google Play. Confira a conexão com a internet.', 'Couldn’t reach Google Play. Check your internet connection.', 'Impossible de joindre Google Play. Vérifie la connexion à Internet.', 'No se pudo contactar con Google Play. Comprueba la conexión a internet.', 'Google Play ist nicht erreichbar. Prüfe die Internetverbindung.'],
    ['A compra ainda não está disponível. Tenta mais tarde.', 'A compra ainda não está disponível. Tente mais tarde.', 'The purchase isn’t available yet. Try again later.', 'L’achat n’est pas encore disponible. Réessaie plus tard.', 'La compra todavía no está disponible. Inténtalo más tarde.', 'Der Kauf ist noch nicht verfügbar. Versuche es später erneut.'],
    ['A compra não foi concluída.', '', 'The purchase wasn’t completed.', 'L’achat n’a pas abouti.', 'La compra no se completó.', 'Der Kauf wurde nicht abgeschlossen.'],
    ['Obrigado! A Pedalada completa está desbloqueada.', 'Obrigado! O Pedalada completo está desbloqueado.', 'Thank you! The full Pedalada is unlocked.', 'Merci ! Pedalada complète est débloquée.', '¡Gracias! Pedalada completa está desbloqueada.', 'Danke! Die Vollversion ist freigeschaltet.'],
    ['O pagamento está pendente. A Pedalada completa desbloqueia assim que for aprovado.', 'O pagamento está pendente. O Pedalada completo desbloqueia assim que for aprovado.', 'The payment is pending. The full Pedalada unlocks as soon as it’s approved.', 'Le paiement est en attente. Pedalada complète se débloque dès qu’il est validé.', 'El pago está pendiente. Pedalada completa se desbloquea en cuanto se apruebe.', 'Die Zahlung steht noch aus. Die Vollversion wird freigeschaltet, sobald sie bestätigt ist.'],
    ['Não encontrei nenhuma compra nesta conta Google.', '', 'No purchase found on this Google account.', 'Aucun achat trouvé sur ce compte Google.', 'No he encontrado ninguna compra en esta cuenta de Google.', 'In diesem Google-Konto wurde kein Kauf gefunden.'],
    ['O telemóvel desligou-se. Volta a ligar a TV na app.', 'O celular se desconectou. Conecte a TV de novo no app.', 'The phone disconnected. Connect the TV again in the app.', 'Le téléphone s’est déconnecté. Reconnecte la télé dans l’appli.', 'El móvil se ha desconectado. Vuelve a conectar la tele en la app.', 'Das Handy wurde getrennt. Verbinde den Fernseher in der App erneut.'],
  ];
  // textos com um nome lá dentro (TV, perfil, aparelho): expressão regular e modelo por língua
  var REGRAS = [
    [/^Inclinação da estrada: (.+)$/, ['Inclinação da estrada: $1', 'Road gradient: $1', 'Pente de la route : $1', 'Pendiente de la carretera: $1', 'Steigung der Straße: $1']],
    [/^Desbloquear · (.+)$/, ['Desbloquear · $1', 'Unlock · $1', 'Débloquer · $1', 'Desbloquear · $1', 'Freischalten · $1']],
    [/^Definições de (.+)$/, ['Configurações de $1', '$1’s settings', 'Réglages de $1', 'Ajustes de $1', 'Einstellungen von $1']],
    [/^A mostrar na (.+)\.$/, ['Mostrando na $1.', 'Showing on $1.', 'Affiché sur $1.', 'Mostrando en $1.', 'Wird auf $1 gezeigt.']],
    [/^A ligar a (.+)…$/, ['Conectando a $1…', 'Connecting to $1…', 'Connexion à $1…', 'Conectando a $1…', 'Verbinde mit $1…']],
    [/^Não foi possível ligar: (.*)$/, ['Não foi possível conectar: $1', 'Couldn’t connect: $1', 'Connexion impossible : $1', 'No se pudo conectar: $1', 'Verbindung nicht möglich: $1']],
    [/^Erro na TV: (.*)$/, ['Erro na TV: $1', 'TV error: $1', 'Erreur de la télé : $1', 'Error en la tele: $1', 'Fernseher-Fehler: $1']],
    [/^Serviços encontrados: (.*)$/, ['Serviços encontrados: $1', 'Services found: $1', 'Services trouvés : $1', 'Servicios encontrados: $1', 'Gefundene Dienste: $1']],
    [/^A app fechou da última vez: (.*)$/, ['O app fechou da última vez: $1', 'The app closed last time: $1', 'L’appli s’est fermée la dernière fois : $1', 'La app se cerró la última vez: $1', 'Die App wurde beim letzten Mal beendet: $1']],
    [/^Encontrei «(.+)», mas ainda não aceita a Pedalada\. Desliga o Chromecast da corrente, volta a ligar e tenta outra vez\.$/, ['Encontrei «$1», mas ainda não aceita o Pedalada. Tire o Chromecast da tomada, ligue de novo e tente outra vez.', 'Found “$1”, but it doesn’t accept Pedalada yet. Unplug the Chromecast, plug it back in and try again.', '« $1 » trouvé, mais il n’accepte pas encore Pedalada. Débranche le Chromecast, rebranche-le et réessaie.', 'He encontrado «$1», pero todavía no acepta Pedalada. Desenchufa el Chromecast, vuelve a enchufarlo e inténtalo otra vez.', '„$1“ gefunden, akzeptiert Pedalada aber noch nicht. Trenne den Chromecast vom Strom, stecke ihn wieder ein und versuche es erneut.']],
    [/^(.+) · sinal (-?\d+) dBm$/, ['$1 · sinal $2 dBm', '$1 · signal $2 dBm', '$1 · signal $2 dBm', '$1 · señal $2 dBm', '$1 · Signal $2 dBm']],
  ];

  var COL = { 'pt-BR': 1, en: 2, fr: 3, es: 4, de: 5 };
  var lingua = 'pt', mapa = null, cache = null, observador = null;
  var NUM = /\d+(?:[.,:]\d+)*/g;

  function escolherInicial() {
    var guardada = null;
    try { guardada = new URLSearchParams(location.search).get('lingua') || localStorage.getItem('pedalada.lingua'); } catch (e) { /* sem armazenamento */ }
    if (LINGUAS.indexOf(guardada) >= 0) return guardada;
    var n = (navigator.language || 'pt').toLowerCase();
    if (n === 'pt-br') return 'pt-BR';
    var base = n.slice(0, 2);
    return LINGUAS.indexOf(base) >= 0 ? base : 'en';
  }
  function construir() {
    mapa = new Map(); cache = new Map();
    var c = COL[lingua];
    if (!c) return;
    T.forEach(function (l) { var v = l[c] || (c === 1 ? l[0] : ''); if (v) mapa.set(l[0], v); });
  }
  function numero(n) { return lingua === 'en' && /^\d+,\d+$/.test(n) ? n.replace(',', '.') : n; }
  // traduz um texto já sem espaços à volta; devolve null se não souber
  function exato(s) {
    var nums = [];
    var chave = s.replace(NUM, function (n) { nums.push(n); return '#'; });
    var t = mapa.get(chave);
    if (t == null && nums.length) t = mapa.get(s) != null ? mapa.get(s) : null;
    if (t == null) return null;
    var i = 0;
    return t.replace(/#/g, function () { return i < nums.length ? numero(nums[i++]) : '#'; });
  }
  function regra(s) {
    var c = COL[lingua] - 1;
    for (var i = 0; i < REGRAS.length; i++) {
      var m = REGRAS[i][0].exec(s);
      if (m) return REGRAS[i][1][c].replace(/\$(\d)/g, function (_, n) { return m[+n]; });
    }
    return null;
  }
  function pedacos(s, separador, juntar) {
    var partes = s.split(separador);
    if (partes.length < 2) return null;
    var algum = false;
    var saida = partes.map(function (p) { var t = frase(p.trim()); if (t != null) algum = true; return t != null ? t : p.trim(); });
    return algum ? saida.join(juntar) : null;
  }
  function frase(s) {
    if (!s) return null;
    return exato(s) || regra(s);
  }
  function t(texto) {
    if (lingua === 'pt' || texto == null) return texto;
    var s = String(texto);
    if (cache.has(s)) return cache.get(s);
    var limpo = s.replace(/\s+/g, ' ').trim(), saida = s;
    if (limpo && /[A-Za-zÀ-ÿ]{2}/.test(limpo)) {
      var r = frase(limpo) || pedacos(limpo, ' · ', ' · ') || pedacos(limpo, /(?<=[.!?…]) +/, ' ');
      if (r != null) saida = s.replace(/^(\s*)[\s\S]*?(\s*)$/, function (_, a, b) { return a + r + b; });
    }
    if (lingua === 'en') saida = saida.replace(/(\d),(\d)/g, '$1.$2'); // vírgula decimal passa a ponto
    if (cache.size > 4000) cache.clear();
    cache.set(s, saida);
    return saida;
  }

  var ATRIBUTOS = ['title', 'placeholder', 'aria-label'];
  function tratarTexto(no) {
    var v = no.nodeValue;
    if (!v || no.__ped === v) return; // é o texto que nós próprios lá pusemos
    var pai = no.parentNode;
    if (pai && /^(SCRIPT|STYLE)$/.test(pai.nodeName)) return;
    no.__pt = v;
    var n = t(v);
    no.__ped = n;
    if (n !== v) no.nodeValue = n;
  }
  function tratarElemento(el) {
    for (var i = 0; i < ATRIBUTOS.length; i++) {
      var a = ATRIBUTOS[i], v = el.getAttribute && el.getAttribute(a);
      if (!v) continue;
      el.__ptA = el.__ptA || {};
      if (el.__pedA && el.__pedA[a] === v) continue;
      el.__ptA[a] = v;
      var n = t(v);
      (el.__pedA = el.__pedA || {})[a] = n;
      if (n !== v) el.setAttribute(a, n);
    }
  }
  function percorrer(raiz) {
    if (raiz.nodeType === 3) return tratarTexto(raiz);
    if (raiz.nodeType !== 1) return;
    tratarElemento(raiz);
    var w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (var n = w.nextNode(); n; n = w.nextNode()) { if (n.nodeType === 3) tratarTexto(n); else tratarElemento(n); }
  }
  // volta a pôr os textos em português (para se poder mudar de língua sem recarregar a página)
  function repor(raiz) {
    var w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (var n = w.nextNode(); n; n = w.nextNode()) {
      if (n.nodeType === 3) { if (n.__pt != null && n.__ped === n.nodeValue) n.nodeValue = n.__pt; n.__ped = null; }
      else if (n.__ptA) { for (var a in n.__ptA) if (n.__pedA && n.__pedA[a] === n.getAttribute(a)) n.setAttribute(a, n.__ptA[a]); n.__pedA = null; }
    }
  }
  function ligarObservador() {
    if (observador || !document.body) return;
    observador = new MutationObserver(function (lista) {
      if (lingua === 'pt') return;
      for (var i = 0; i < lista.length; i++) {
        var m = lista[i];
        if (m.type === 'characterData') tratarTexto(m.target);
        else if (m.type === 'attributes') tratarElemento(m.target);
        else for (var j = 0; j < m.addedNodes.length; j++) percorrer(m.addedNodes[j]);
      }
    });
    observador.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATRIBUTOS });
  }
  function definir(l, guardar) {
    if (LINGUAS.indexOf(l) < 0) l = 'pt';
    if (guardar) { try { localStorage.setItem('pedalada.lingua', l); } catch (e) { /* sem armazenamento */ } }
    if (document.body && lingua !== 'pt') repor(document.body);
    lingua = l;
    construir();
    document.documentElement.lang = l;
    if (document.body) { ligarObservador(); if (lingua !== 'pt') percorrer(document.body); }
  }

  P.I18n = {
    linguas: LINGUAS, nomes: NOMES, t: t, definir: definir,
    lingua: function () { return lingua; },
    locale: function () { return LOCALES[lingua] || 'pt-PT'; },
  };
  lingua = escolherInicial();
  construir();
  document.documentElement.lang = lingua;
  if (document.body) definir(lingua); else document.addEventListener('DOMContentLoaded', function () { definir(lingua); });
})(window.Pedalada = window.Pedalada || {});
