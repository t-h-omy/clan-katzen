/**
 * What cats say. The first lines of each follow GDD §12.2 and §14.3 word for word.
 * They speak to the player by name or directly, never with a guess about gender.
 */
export const talk = {
  'talk.T01.naming.1': 'Heute beginnt dein Weg als Schüler des DonnerClans.',
  'talk.T01.naming.2': 'Von nun an trägst du den Namen {apprenticeName}.',
  'talk.T01.naming.3':
    'Birkenfeder wird dich begleiten und dir zeigen, was unser Clan von einer Kriegerkatze erwartet.',
  'talk.T01.naming.accept': 'Ich bin bereit.',
  'talk.T01.naming.later': 'Gib mir noch einen Moment.',
  'talk.T01.named': 'Hörst du sie? Rings um den Hochstein rufen die Katzen deinen Namen.',
  'talk.T01.welcome.1':
    'Komm. Bevor du den Wald kennenlernst, sollst du wissen, wo dein Zuhause ist.',
  'talk.T01.welcome.2':
    'Sieh dir den Frischbeutehaufen, den Heilerbau und den Schülerbau an. Ich warte beim Haufen auf dich.',
  'talk.T01.guide':
    'Lass dir Zeit. Den Haufen, den Heilerbau und den Schülerbau solltest du kennen, bevor wir weitermachen.',
  'talk.T01.sendOff': 'Geh nur, {currentName}. Birkenfeder wartet beim Frischbeutehaufen auf dich.',
  'talk.T01.report.1':
    'Gut gemacht, {currentName}. Jetzt weißt du, wo du satt wirst, wo Wunden versorgt werden und wo dein Nest liegt.',
  'talk.T01.report.2': 'Bald zeige ich dir, wie man sich an eine Maus heranschleicht.',

  'talk.leader.day1': 'Ein ruhiger Wald ist nicht selbstverständlich.',
  'talk.leader.day2':
    'Vom Hochstein aus sehe ich jede Katze im Lager. So merke ich schnell, wem heute etwas fehlt.',
  'talk.leader.hardTimes': 'Der Clan erinnert sich daran, wer in schwierigen Tagen bei ihm bleibt.',
  'talk.leader.share': 'Du bringst Beute mit. Haben die Jungen und die Ältesten schon gefressen?',
  'talk.leader.thanks': 'Du hast deine Beute mit mir geteilt. So etwas merke ich mir.',

  'talk.deputy.gathering': 'Eschenstern wartet am Hochstein. Nimm dir Zeit, aber nicht zu viel.',
  'talk.deputy.welcome': 'Willkommen, {currentName}. Halte von jetzt an Augen und Ohren offen.',
  'talk.deputy.day1': 'Sieh nach, wo du heute am meisten gebraucht wirst.',
  'talk.deputy.day2': 'Wer am Tor Wache hält, hört den Wald zuerst.',
  'talk.deputy.borders': 'An unserer Grenze sind die Markierungen schwach geworden.',
  'talk.deputy.share':
    'Zuerst die Jungen und die Ältesten. Wenn dann noch etwas übrig ist, sage ich nicht Nein.',
  'talk.deputy.thanks': 'Danke für die Beute. Mit vollem Bauch wacht es sich leichter.',

  'talk.healer.gathering': 'Aufgeregt? Atme ruhig. Eschenstern hat noch niemanden gebissen.',
  'talk.healer.welcome':
    'Schön, dass du jetzt im Schülerbau schläfst, {currentName}. Wenn dir etwas wehtut, komm zuerst zu mir.',
  'talk.healer.day1': 'Ringelblume, Spinnweben, Schafgarbe: Jedes Kraut hat seine Aufgabe.',
  'talk.healer.day2': 'Hör auf deinen Körper. Er sagt dir früh genug, wann du eine Pause brauchst.',
  'talk.healer.hurt': 'Ruh dich aus, bevor aus einem Kratzer etwas Größeres wird.',
  'talk.healer.herbs': 'Mein Vorrat ist knapp. Kennst du die Kräuterwiese am Bach?',
  'talk.healer.share': 'Zwischen all den Kräutern vergesse ich immer das Fressen.',
  'talk.healer.thanks': 'Du hast an mich gedacht. Das hilft fast so gut wie ein Kraut.',

  'talk.birch.gathering': 'Geh ruhig zu Eschenstern. Ich höre von hier aus zu.',
  'talk.birch.day1': 'Sieh dir den Wald genau an. Er zeigt dir mehr, als ich erklären kann.',
  'talk.birch.day2': 'Fehler gehören dazu. Wichtig ist nur, dass du es noch einmal versuchst.',
  'talk.birch.learned': 'Du hast seit deiner ersten Jagd viel gelernt.',
  'talk.birch.hungry': 'Auch Krieger dürfen um Hilfe bitten, {currentName}.',
  'talk.birch.share': 'Zuerst die Jungen und die Ältesten. Danach teile ich gern mit dir.',
  'talk.birch.thanks': 'Du teilst deine Beute. Genau das hält einen Clan zusammen.',

  'talk.reed.gathering': 'Ein neuer Name macht noch keine Kriegerkatze. Aber er ist ein Anfang.',
  'talk.reed.welcome': '{currentName} also. Mal sehen, was du daraus machst.',
  'talk.reed.day1': 'Ich mag den Wald am liebsten, wenn ich jede Spur kenne.',
  'talk.reed.day2': 'Vertrau deiner Nase. Sie irrt sich seltener als deine Augen.',
  'talk.reed.share': 'Ich bettle nicht. Aber ich würde auch nicht ablehnen.',
  'talk.reed.thanks': 'Das mit der Beute war anständig von dir.',

  'talk.amber.gathering': 'Los, geh schon! Ich will endlich deinen Namen hören.',
  'talk.amber.welcome': '{currentName}! Das klingt nach schnellen Pfoten.',
  'talk.amber.day1': 'Ich wette, unter der alten Eiche versteckt sich etwas.',
  'talk.amber.day2':
    'Beim Jagen gewinnt nicht, wer am schnellsten rennt, sondern wer am längsten stillhält.',
  'talk.amber.plenty': 'So viel Beute habe ich heute nicht erwartet!',
  'talk.amber.share': 'Ist das frische Beute? Ich könnte ein ganzes Kaninchen verschlingen.',
  'talk.amber.thanks':
    'Du hast mir etwas abgegeben! Bei meinem nächsten guten Fang denke ich an dich.',

  'talk.fern.gathering':
    'Haselpfote ist vor der Ernennung über die eigenen Pfoten gestolpert. Du machst das schon.',
  'talk.fern.welcome':
    'Ab heute gehörst du zu den Schülern, {currentName}. Keine Sorge, die Arbeit macht fast Spaß.',
  'talk.fern.day1': 'Im Wald gibt es immer einen Weg, manchmal auch zwei.',
  'talk.fern.day2': 'Wenn du nasse Pfoten hast, bist du am Bach. So einfach ist das mit den Wegen.',
  'talk.fern.share': 'Mein Bauch knurrt so laut, dass mich jede Maus von Weitem hört.',
  'talk.fern.thanks': 'Satt denkt es sich besser. Das habe ich dir zu verdanken.',

  'talk.ash.gathering': 'Steh gerade, wenn Eschenstern mit dir spricht. Dann zitterst du weniger.',
  'talk.ash.welcome':
    'Regenpfote freut sich auf dich, {currentName}. Endlich gibt es jemanden zum Kräftemessen.',
  'talk.ash.day1': 'Regenpfote lernt schnell. Heute üben wir das Ausweichen.',
  'talk.ash.day2': 'Wer gewinnen will, muss zuerst lernen zu warten.',
  'talk.ash.share': 'Üben mit leerem Magen ist kein Üben. Ich habe heute noch nichts gefressen.',
  'talk.ash.thanks': 'Du hast geteilt, ohne zu zögern. Das ist mir aufgefallen.',

  'talk.thorn.gathering': 'Dir passiert nichts. Alle hier wünschen sich, dass es dir gelingt.',
  'talk.thorn.welcome':
    'Wenn du dich einmal verläufst, {currentName}: Bleib stehen und lausche. Das Lager hört man weit.',
  'talk.thorn.day1': 'Am Waldrand ist es heute ungewöhnlich still.',
  'talk.thorn.day2': 'Ich sehe lieber einmal zu oft nach als einmal zu wenig.',
  'talk.thorn.evening': 'Bleib nicht zu lange allein da draußen.',
  'talk.thorn.share':
    'Nimm zuerst, was du selbst brauchst. Wenn etwas übrig bleibt, freue ich mich.',
  'talk.thorn.thanks': 'Du hast mir geholfen. Wenn du mich brauchst, bin ich da.',

  'talk.apprentice1.gathering': 'Gleich bist du dran! Ich habe damals kein Wort herausgebracht.',
  'talk.apprentice1.welcome':
    'Willkommen im Schülerbau, {currentName}! Das freie Nest neben meinem gehört dir.',
  'talk.apprentice1.day1': 'Farnschweif kennt jeden Pfad im Wald. Ich kenne schon fast die Hälfte.',
  'talk.apprentice1.day2':
    'Weißt du, warum Mäuse nachts so laut sind? Ich auch nicht. Aber ich finde es heraus.',
  'talk.apprentice1.stalk': 'Kannst du mir zeigen, wie man so leise schleicht?',
  'talk.apprentice1.dream': 'Wenn ich Krieger bin, möchte ich genauso gut jagen.',
  'talk.apprentice1.share': 'Ich habe solchen Hunger, dass ich schon von Mäusen träume.',
  'talk.apprentice1.thanks': 'Deine Beute war die beste seit Langem!',

  'talk.apprentice2.gathering':
    'Geh schon nach vorn! Danach zeige ich dir, wer hier am schnellsten rennt.',
  'talk.apprentice2.welcome':
    'Endlich noch jemand zum Üben, {currentName}! Aber glaub nicht, dass ich dich gewinnen lasse.',
  'talk.apprentice2.day1': 'Ich bin mir sicher, ich treffe heute schneller als gestern.',
  'talk.apprentice2.day2':
    'Aschensprung sagt, ich soll auch mal stillhalten. Das ist das Schwerste überhaupt.',
  'talk.apprentice2.share': 'Nach dem Üben könnte ich drei Mäuse auf einmal fressen.',
  'talk.apprentice2.thanks': 'Danke für die Beute! Beim nächsten Mal bringe ich dir etwas mit.',

  'talk.queen.gathering':
    'Meine Kleinen reden seit dem Morgengrauen von nichts anderem als von dir.',
  'talk.queen.welcome':
    'Eben warst du selbst noch so klein wie die beiden. Ich freue mich für dich, {currentName}.',
  'talk.queen.day1': 'Die Kleinen halten mich den ganzen Tag auf Trab.',
  'talk.queen.day2': 'Wenn die beiden endlich schlafen, ist es hier am schönsten.',
  'talk.queen.share': 'Kieseljunges und Flockenjunges zuerst. Was übrig bleibt, nehme ich gern.',
  'talk.queen.thanks': 'Danke, dass du an die Kinderstube gedacht hast.',

  'talk.kit1.gathering': 'Kriegst du jetzt einen neuen Namen? Ich will auch einen!',
  'talk.kit1.welcome': '{currentName}, {currentName}! Spielst du trotzdem noch mit uns?',
  'talk.kit1.day1': 'Hast du schon einen Fuchs gesehen? Einen echten?',
  'talk.kit1.day2': 'Wenn ich groß bin, gehe ich auch in den Wald!',
  'talk.kit1.share': 'Ist das für mich? Bitte, bitte, bitte!',
  'talk.kit1.thanks': 'Deine Beute war riesig! Also, fast riesig.',

  'talk.kit2.gathering': 'Ich hätte Angst, da vorn zu stehen. Du auch?',
  'talk.kit2.welcome': 'Dein Name ist schön.',
  'talk.kit2.day1': 'Bleibst du noch ein bisschen hier?',
  'talk.kit2.day2': 'Kieseljunges sagt, im Wald wohnen Ungeheuer. Stimmt das?',
  'talk.kit2.sun': 'Ich mag es, wenn die Sonne in die Kinderstube scheint.',
  'talk.kit2.share': 'Das riecht gut. Darf ich ein kleines Stück?',
  'talk.kit2.thanks': 'Du hast mir etwas mitgebracht. Das war lieb.',

  'talk.elder1.gathering':
    'Ich habe schon viele junge Katzen dort stehen sehen. Gezittert haben sie alle.',
  'talk.elder1.welcome': '{currentName}. Ein guter Name. Er wird sich mit Geschichten füllen.',
  'talk.elder1.day1': 'Der Wald war schon vor deiner ersten Jagd voller Geschichten.',
  'talk.elder1.day2':
    'Setz dich, wenn du Zeit hast. Von der alten Eiche könnte ich bis zum Abend erzählen.',
  'talk.elder1.share': 'Meine Zähne sind alt, aber eine weiche Maus schaffen sie noch.',
  'talk.elder1.thanks': 'Das war freundlich von dir. Ich werde es nicht vergessen.',

  'talk.elder2.gathering':
    'Weck mich, wenn das Gerede vorbei ist. Nein, warte. Deinen Namen will ich hören.',
  'talk.elder2.welcome':
    '{currentName}, soso. Komm ruhig öfter vorbei. Aber leise, wenn ich schlafe.',
  'talk.elder2.day1': 'Man hört mehr, wenn man einmal den Mund hält.',
  'talk.elder2.day2': 'Früher war der Wald auch nicht besser. Wir waren nur jünger.',
  'talk.elder2.share': 'Willst du mir das nur zeigen, oder darf ich es auch fressen?',
  'talk.elder2.thanks': 'Eine warme Mahlzeit ist mehr wert als tausend Versprechen.',
} as const;
