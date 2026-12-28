// Koordinat 514 kabupaten dan kota di Indonesia buat jadwal sholat (sholat.js): nama | lintang | bujur | jam dari UTC
// | dataran tinggi (1 = terbit dan maghrib digeser 4 menit, 2 = subuh dan isya juga; dicocokkan dengan jadwal Kemenag 28 Des 2026).
// Sumber: github.com/cahyadsn/wilayah (MIT, hak cipta 2017-2025 Cahya DSN), titik ibu kota tiap daerah.
const DATA = `Kab. Aceh Barat|4.153|96.131|7
Kab. Aceh Barat Daya|3.739|96.852|7
Kab. Aceh Besar|5.297|95.611|7
Kab. Aceh Jaya|4.624|95.617|7
Kab. Aceh Selatan|3.255|97.174|7
Kab. Aceh Singkil|2.271|97.815|7
Kab. Aceh Tamiang|4.301|98.046|7
Kab. Aceh Tengah|4.622|96.846|7|1
Kab. Aceh Tenggara|3.473|97.819|7
Kab. Aceh Timur|4.933|97.784|7
Kab. Aceh Utara|5.076|97.303|7
Kab. Agam|-0.315|100.03|7
Kab. Alor|-8.209|124.573|8
Kota Ambon|-3.694|128.181|9
Kab. Asahan|2.988|99.613|7
Kab. Asmat|-5.541|138.137|9
Kab. Badung|-8.602|115.179|8
Kab. Balangan|-2.364|115.471|8
Kota Balikpapan|-1.276|116.828|8
Kota Banda Aceh|5.55|95.318|7
Kota Bandar Lampung|-5.43|105.263|7
Kab. Bandung|-7.022|107.528|7|1
Kota Bandung|-6.911|107.61|7|1
Kab. Bandung Barat|-6.865|107.492|7|1
Kab. Banggai|-0.994|122.789|8
Kab. Banggai Kepulauan|-1.312|123.298|8
Kab. Banggai Laut|-1.606|123.496|8
Kab. Bangka|-1.887|106.105|7
Kab. Bangka Barat|-2.059|105.201|7
Kab. Bangka Selatan|-3.02|106.512|7
Kab. Bangka Tengah|-2.515|106.416|7
Kab. Bangkalan|-7.046|112.737|7
Kab. Bangli|-8.462|115.352|8
Kab. Banjar|-3.409|114.848|8
Kota Banjar|-7.362|108.56|7
Kota Banjarbaru|-3.439|114.831|8
Kota Banjarmasin|-3.327|114.589|8
Kab. Banjarnegara|-7.396|109.696|7
Kab. Bantaeng|-5.553|119.967|8
Kab. Bantul|-7.886|110.328|7
Kab. Banyuasin|-2.917|104.407|7
Kab. Banyumas|-7.423|109.23|7
Kab. Banyuwangi|-8.223|114.366|7
Kab. Barito Kuala|-2.978|114.766|8
Kab. Barito Selatan|-1.719|114.845|7
Kab. Barito Timur|-2.115|115.169|7
Kab. Barito Utara|-0.952|114.898|7
Kab. Barru|-4.414|119.617|8
Kota Batam|1.129|104.055|7
Kab. Batang|-6.911|109.73|7
Kab. Batanghari|-1.694|103.273|7
Kota Batu|-7.863|112.513|7|1
Kab. Batu Bara|3.172|99.421|7
Kota Bau Bau|-5.485|122.585|8
Kab. Bekasi|-6.247|107.148|7
Kota Bekasi|-6.236|106.994|7
Kab. Belitung|-2.742|107.654|7
Kab. Belitung Timur|-2.883|108.239|7
Kab. Belu|-9.106|124.874|8
Kab. Bener Meriah|4.703|96.862|7|1
Kab. Bengkalis|1.473|102.113|7
Kab. Bengkayang|0.869|109.497|7
Kota Bengkulu|-3.793|102.261|7
Kab. Bengkulu Selatan|-4.44|102.895|7
Kab. Bengkulu Tengah|-3.773|102.39|7
Kab. Bengkulu Utara|-3.437|102.202|7
Kab. Berau|2.15|117.508|8
Kab. Biak Numfor|-1.171|136.09|9
Kab. Bima|-8.557|118.67|8
Kota Bima|-8.462|118.749|8
Kota Binjai|3.603|98.483|7
Kab. Bintan|1.087|104.502|7
Kab. Bireuen|5.208|96.726|7
Kota Bitung|1.445|125.182|8
Kab. Blitar|-8.124|112.213|7
Kota Blitar|-8.099|112.165|7
Kab. Blora|-6.97|111.415|7
Kab. Boalemo|0.529|122.348|8
Kab. Bogor|-6.479|106.825|7
Kota Bogor|-6.595|106.794|7|1
Kab. Bojonegoro|-7.15|111.882|7
Kab. Bolaang Mongondow|0.871|124.024|8
Kab. Bolaang Mongondow Selatan|0.384|124.048|8
Kab. Bolaang Mongondow Timur|0.769|124.613|8
Kab. Bolaang Mongondow Utara|0.906|123.259|8
Kab. Bombana|-4.747|122.011|8
Kab. Bondowoso|-7.914|113.822|7
Kab. Bone|-4.539|120.309|8
Kab. Bone Bolango|0.557|123.144|8
Kota Bontang|0.07|117.444|8
Kab. Boven Digoel|-6.1|140.321|9
Kab. Boyolali|-7.546|110.611|7
Kab. Brebes|-6.87|109.039|7
Kota Bukittinggi|-0.285|100.368|7|1
Kab. Buleleng|-8.125|115.093|8
Kab. Bulukumba|-5.558|120.193|8
Kab. Bulungan|2.841|117.398|8
Kab. Bungo|-1.516|102.119|7
Kab. Buol|1.169|121.41|8
Kab. Buru|-3.259|127.103|9
Kab. Buru Selatan|-3.838|126.734|9
Kab. Buton|-5.496|122.84|8
Kab. Buton Selatan|-5.608|122.601|8
Kab. Buton Tengah|-5.316|122.532|8
Kab. Buton Utara|-4.801|122.983|8
Kab. Ciamis|-7.326|108.351|7
Kab. Cianjur|-6.823|107.139|7
Kab. Cilacap|-7.726|109.01|7
Kota Cilegon|-6.01|106.042|7
Kota Cimahi|-6.871|107.555|7|1
Kab. Cirebon|-6.765|108.479|7
Kota Cirebon|-6.707|108.558|7
Kab. Dairi|2.748|98.314|7|1
Kab. Deiyai|-4.032|136.299|9|1
Kab. Deli Serdang|3.551|98.866|7
Kab. Demak|-6.891|110.638|7
Kota Denpasar|-8.654|115.217|8
Kota Depok|-6.394|106.823|7
Kab. Dharmasraya|-0.953|101.494|7
Kab. Dogiyai|-4.005|136.038|9|1
Kab. Dompu|-8.534|118.465|8
Kab. Donggala|-0.678|119.753|8
Kota Dumai|1.605|101.392|7
Kab. Empat Lawang|-3.61|103.103|7
Kab. Ende|-8.843|121.662|8
Kab. Enrekang|-3.588|119.77|8
Kab. Fak Fak|-2.929|132.294|9
Kab. Flores Timur|-8.326|123.003|8
Kab. Garut|-7.203|107.886|7|1
Kab. Gayo Lues|3.993|97.325|7|1
Kab. Gianyar|-8.541|115.324|8
Kab. Gorontalo|0.629|122.981|8
Kota Gorontalo|0.532|123.06|8
Kab. Gorontalo Utara|0.791|122.869|8
Kab. Gowa|-5.2|119.453|8
Kab. Gresik|-7.171|112.6|7
Kab. Grobogan|-7.082|110.917|7
Kab. Gunung Mas|-1.127|113.844|7
Kab. Gunungkidul|-7.964|110.602|7
Kota Gunungsitoli|1.283|97.613|7
Kab. Halmahera Barat|1.08|127.48|9
Kab. Halmahera Selatan|-0.645|127.505|9
Kab. Halmahera Tengah|0.33|127.87|9
Kab. Halmahera Timur|0.677|128.284|9
Kab. Halmahera Utara|1.728|127.992|9
Kab. Hulu Sungai Selatan|-2.787|115.266|8
Kab. Hulu Sungai Tengah|-2.585|115.385|8
Kab. Hulu Sungai Utara|-2.419|115.254|8
Kab. Humbang Hasundutan|2.25|98.79|7|1
Kab. Indragiri Hilir|-0.315|103.158|7
Kab. Indragiri Hulu|-0.393|102.438|7
Kab. Indramayu|-6.327|108.323|7
Kab. Intan Jaya|-3.741|137.044|9|2
Kota Jakarta Barat|-6.184|106.737|7
Kota Jakarta Pusat|-6.173|106.819|7
Kota Jakarta Selatan|-6.248|106.808|7
Kota Jakarta Timur|-6.214|106.944|7
Kota Jakarta Utara|-6.12|106.892|7
Kota Jambi|-1.631|103.607|7
Kab. Jayapura|-2.55|140.477|9
Kota Jayapura|-2.563|140.693|9
Kab. Jayawijaya|-4.099|138.943|9|1
Kab. Jember|-8.17|113.702|7
Kab. Jembrana|-8.357|114.637|8
Kab. Jeneponto|-5.677|119.749|8
Kab. Jepara|-6.59|110.668|7
Kab. Jombang|-7.556|112.235|7
Kab. Kaimana|-3.64|133.74|9
Kab. Kampar|0.314|101.018|7
Kab. Kapuas|-2.964|114.416|7
Kab. Kapuas Hulu|0.879|112.925|7
Kab. Karanganyar|-7.596|110.94|7
Kab. Karangasem|-8.439|115.612|8
Kab. Karawang|-6.302|107.305|7
Kab. Karimun|1.033|103.376|7
Kab. Karo|3.111|98.501|7|1
Kab. Katingan|-1.881|113.399|7
Kab. Kaur|-4.759|103.349|7
Kab. Kayong Utara|-1.253|109.954|7
Kab. Kebumen|-7.668|109.654|7
Kab. Kediri|-7.802|112.041|7
Kota Kediri|-7.812|112.014|7
Kab. Keerom|-2.909|140.773|9
Kab. Kendal|-6.923|110.204|7
Kota Kendari|-3.973|122.512|8
Kab. Kep. Siau Tagulandang Biaro|2.745|125.362|8
Kab. Kepahiang|-3.625|102.556|7|1
Kab. Kepulauan Anambas|3.215|106.249|7
Kab. Kepulauan Aru|-5.775|134.215|9
Kab. Kepulauan Mentawai|-2.054|99.58|7
Kab. Kepulauan Meranti|1.001|102.726|7
Kab. Kepulauan Sangihe|3.612|125.5|8
Kab. Kepulauan Selayar|-6.12|120.466|8
Kab. Kepulauan Seribu|-5.746|106.613|7
Kab. Kepulauan Sula|-2.007|125.964|9
Kab. Kepulauan Talaud|4.006|126.682|8
Kab. Kepulauan Tanimbar|-7.97|131.312|9
Kab. Kepulauan Yapen|-1.874|136.237|9
Kab. Kerinci|-2.057|101.388|7|1
Kab. Ketapang|-1.844|109.979|7
Kab. Klaten|-7.712|110.592|7
Kab. Klungkung|-8.534|115.403|8
Kab. Kolaka|-4.061|121.616|8
Kab. Kolaka Timur|-4.001|121.862|8
Kab. Kolaka Utara|-3.49|120.888|8
Kab. Konawe|-3.854|122.043|8
Kab. Konawe Kepulauan|-4.053|122.989|8
Kab. Konawe Selatan|-4.332|122.281|8
Kab. Konawe Utara|-3.512|122.111|8
Kab. Kotabaru|-3.236|116.228|8
Kota Kotamobagu|0.743|124.313|8
Kab. Kotawaringin Barat|-2.692|111.634|7
Kab. Kotawaringin Timur|-2.538|112.941|7
Kab. Kuantan Singingi|-0.505|101.538|7
Kab. Kubu Raya|-0.127|109.404|7
Kab. Kudus|-6.806|110.842|7
Kab. Kulon Progo|-7.858|110.159|7
Kab. Kuningan|-6.976|108.483|7|1
Kab. Kupang|-10.073|123.864|8
Kota Kupang|-10.154|123.619|8
Kab. Kutai Barat|-0.237|115.696|8
Kab. Kutai Kartanegara|-0.443|116.999|8
Kab. Kutai Timur|0.526|117.608|8
Kab. Labuhanbatu|2.07|99.857|7
Kab. Labuhanbatu Selatan|1.868|100.041|7
Kab. Labuhanbatu Utara|2.563|99.658|7
Kab. Lahat|-3.778|103.55|7
Kab. Lamandau|-2.185|111.428|7
Kab. Lamongan|-7.121|112.415|7
Kab. Lampung Barat|-5.019|104.061|7|1
Kab. Lampung Selatan|-5.718|105.585|7
Kab. Lampung Tengah|-4.977|105.21|7
Kab. Lampung Timur|-5.048|105.528|7
Kab. Lampung Utara|-4.829|104.887|7
Kab. Landak|0.375|109.938|7
Kab. Langkat|3.743|98.448|7
Kota Langsa|4.469|97.966|7
Kab. Lanny Jaya|-3.924|138.45|9|2
Kab. Lebak|-6.361|106.246|7
Kab. Lebong|-3.157|102.183|7
Kab. Lembata|-8.36|123.459|8|1
Kota Lhokseumawe|5.179|97.149|7
Kab. Lima Puluh Kota|-0.152|100.661|7
Kab. Lingga|-0.21|104.605|7
Kab. Lombok Barat|-8.681|116.137|8
Kab. Lombok Tengah|-8.706|116.27|8
Kab. Lombok Timur|-8.651|116.53|8
Kab. Lombok Utara|-8.356|116.159|8
Kota Lubuk Linggau|-3.326|102.825|7
Kab. Lumajang|-8.135|113.224|7
Kab. Luwu|-3.395|120.366|8
Kab. Luwu Timur|-2.616|121.124|8
Kab. Luwu Utara|-2.55|120.346|8
Kab. Madiun|-7.539|111.653|7
Kota Madiun|-7.624|111.521|7
Kab. Magelang|-7.597|110.224|7
Kota Magelang|-7.504|110.221|7
Kab. Magetan|-7.656|111.329|7
Kab. Mahakam Ulu|0.506|115.271|8
Kab. Majalengka|-6.836|108.228|7
Kab. Majene|-3.548|118.959|8
Kota Makassar|-5.133|119.408|8
Kab. Malaka|-9.445|124.918|8
Kab. Malang|-8.105|112.573|7
Kota Malang|-7.978|112.634|7
Kab. Malinau|3.552|116.622|8
Kab. Maluku Barat Daya|-8.148|127.802|9
Kab. Maluku Tengah|-3.304|128.954|9
Kab. Maluku Tenggara|-5.683|132.717|9
Kab. Mamasa|-2.956|119.363|8|1
Kab. Mamberamo Raya|-2.371|138.05|9
Kab. Mamberamo Tengah|-3.672|139.061|9|1
Kab. Mamuju|-2.69|118.885|8
Kab. Mamuju Tengah|-2.082|119.301|8
Kota Manado|1.485|124.849|8
Kab. Mandailing Natal|0.797|99.579|7
Kab. Manggarai|-8.611|120.464|8|1
Kab. Manggarai Barat|-8.496|119.894|8
Kab. Manggarai Timur|-8.749|120.609|8
Kab. Manokwari|-0.891|134.04|9
Kab. Manokwari Selatan|-1.506|134.169|9
Kab. Mappi|-6.528|139.319|9
Kab. Maros|-5.016|119.574|8
Kota Mataram|-8.583|116.108|8
Kab. Maybrat|-1.257|132.499|9
Kota Medan|3.59|98.675|7
Kab. Melawi|-0.377|111.764|7
Kab. Mempawah|0.351|108.962|7
Kab. Merangin|-2.06|102.274|7
Kab. Merauke|-8.509|140.41|9
Kab. Mesuji|-3.873|105.428|7
Kota Metro|-5.114|105.307|7
Kab. Mimika|-4.456|136.854|9
Kab. Minahasa|1.301|124.911|8|1
Kab. Minahasa Selatan|1.213|124.597|8
Kab. Minahasa Tenggara|1.042|124.798|8
Kab. Minahasa Utara|1.459|124.975|8
Kab. Mojokerto|-7.463|112.433|7
Kota Mojokerto|-7.463|112.433|7
Kab. Morowali|-2.481|121.934|8
Kab. Morowali Utara|-1.977|121.336|8
Kab. Muara Enim|-3.656|103.777|7
Kab. Muaro Jambi|-1.448|103.515|7
Kab. Mukomuko|-2.553|101.104|7
Kab. Muna|-4.798|122.719|8
Kab. Muna Barat|-4.792|122.494|8
Kab. Murung Raya|-0.64|114.569|7
Kab. Musi Banyuasin|-2.889|103.84|7
Kab. Musi Rawas|-3.244|103.012|7
Kab. Musi Rawas Utara|-2.735|102.901|7
Kab. Nabire|-3.363|135.504|9
Kab. Nagan Raya|4.169|96.324|7
Kab. Nagekeo|-8.575|121.281|8
Kab. Natuna|3.923|108.337|7
Kab. Nduga|-4.407|138.239|9
Kab. Ngada|-8.785|120.975|8|1
Kab. Nganjuk|-7.602|111.902|7
Kab. Ngawi|-7.401|111.445|7
Kab. Nias|1.242|97.65|7
Kab. Nias Barat|0.999|97.495|7
Kab. Nias Selatan|0.583|97.778|7
Kab. Nias Utara|1.389|97.381|7
Kab. Nunukan|4.077|117.719|8
Kab. Ogan Ilir|-3.261|104.653|7
Kab. Ogan Komering Ilir|-3.412|104.823|7
Kab. Ogan Komering Ulu|-4.166|104.198|7
Kab. Ogan Komering Ulu Selatan|-4.532|104.095|7
Kab. Ogan Komering Ulu Timur|-4.369|104.358|7
Kab. Pacitan|-8.194|111.103|7
Kota Padang|-0.876|100.387|7
Kab. Padang Lawas|1.056|99.776|7
Kab. Padang Lawas Utara|1.495|99.62|7
Kota Padang Panjang|-0.462|100.39|7|1
Kab. Padang Pariaman|-0.621|100.307|7
Kota Padangsidimpuan|1.378|99.271|7
Kota Pagar Alam|-4.039|103.197|7|1
Kab. Pakpak Bharat|2.541|98.323|7|1
Kota Palangkaraya|-2.174|113.88|7
Kota Palembang|-2.991|104.757|7
Kota Palopo|-3.008|120.202|8
Kota Palu|-0.9|119.891|8
Kab. Pamekasan|-7.157|113.472|7
Kab. Pandeglang|-6.317|106.115|7
Kab. Pangandaran|-7.615|108.499|7
Kab. Pangkajene dan Kepulauan|-4.846|119.56|8
Kota Pangkal Pinang|-2.141|106.116|7
Kab. Paniai|-3.941|136.422|9|2
Kota Parepare|-4.028|119.633|8
Kota Pariaman|-0.629|100.138|7
Kab. Parigi Moutong|-0.805|120.16|8
Kab. Pasaman|0.14|100.167|7
Kab. Pasaman Barat|0.11|99.828|7
Kab. Pasangkayu|-1.174|119.377|8
Kab. Paser|-1.91|116.191|8
Kab. Pasuruan|-7.649|112.905|7
Kota Pasuruan|-7.647|112.909|7
Kab. Pati|-6.752|111.04|7
Kota Payakumbuh|-0.223|100.632|7
Kab. Pegunungan Arfak|-1.325|133.917|9|2
Kab. Pegunungan Bintang|-4.891|140.64|9|1
Kab. Pekalongan|-7.025|109.591|7
Kota Pekalongan|-6.897|109.662|7
Kota Pekanbaru|0.513|101.447|7
Kab. Pelalawan|0.384|101.842|7
Kab. Pemalang|-6.893|109.381|7
Kota Pematangsiantar|2.956|99.062|7
Kab. Penajam Paser Utara|-1.308|116.727|8
Kab. Penukal Abab Lematang Ilir|-3.31|103.884|7
Kab. Pesawaran|-5.398|105.07|7
Kab. Pesisir Barat|-5.188|103.935|7
Kab. Pesisir Selatan|-1.348|100.578|7
Kab. Pidie|5.368|95.958|7
Kab. Pidie Jaya|5.229|96.245|7
Kab. Pinrang|-3.809|119.65|8
Kab. Pohuwato|0.706|121.72|8
Kab. Polewali Mandar|-3.408|119.311|8
Kab. Ponorogo|-7.871|111.463|7
Kota Pontianak|-0.022|109.338|7
Kab. Poso|-1.395|120.755|8
Kota Prabumulih|-3.369|104.308|7
Kab. Pringsewu|-5.344|105.006|7
Kab. Probolinggo|-7.762|113.416|7
Kota Probolinggo|-7.754|113.214|7
Kab. Pulang Pisau|-2.716|114.305|7
Kab. Pulau Morotai|2.013|128.284|9
Kab. Pulau Taliabu|-1.947|124.387|9
Kab. Puncak|-3.972|137.642|9|2
Kab. Puncak Jaya|-3.716|137.988|9|2
Kab. Purbalingga|-7.389|109.364|7
Kab. Purwakarta|-6.556|107.441|7
Kab. Purworejo|-7.714|110.008|7
Kab. Raja Ampat|-0.419|130.829|9
Kab. Rejang Lebong|-3.478|102.532|7|1
Kab. Rembang|-6.703|111.343|7
Kab. Rokan Hilir|2.099|100.818|7
Kab. Rokan Hulu|0.9|100.307|7
Kab. Rote Ndao|-10.758|123.063|8
Kota Sabang|5.893|95.321|7
Kab. Sabu Raijua|-10.453|121.878|8
Kota Salatiga|-7.33|110.501|7|1
Kota Samarinda|-0.491|117.146|8
Kab. Sambas|1.361|109.329|7
Kab. Samosir|2.56|98.722|7|1
Kab. Sampang|-7.188|113.237|7
Kab. Sanggau|0.123|110.596|7
Kab. Sarmi|-1.869|138.744|9
Kab. Sarolangun|-2.313|102.75|7
Kota Sawahlunto|-0.675|100.768|7
Kab. Sekadau|0.007|110.955|7
Kab. Seluma|-4.078|102.556|7
Kab. Semarang|-7.129|110.404|7
Kota Semarang|-6.982|110.412|7
Kab. Seram Bagian Barat|-3.067|128.23|9
Kab. Seram Bagian Timur|-3.104|130.489|9
Kab. Serang|-6.115|106.152|7
Kota Serang|-6.12|106.173|7
Kab. Serdang Bedagai|3.491|99.126|7
Kab. Seruyan|-3.414|112.542|7
Kab. Siak|0.805|102.02|7
Kota Sibolga|1.746|98.776|7
Kab. Sidenreng Rappang|-3.933|119.769|8
Kab. Sidoarjo|-7.447|112.718|7
Kab. Sigi|-1.047|119.95|8
Kab. Sijunjung|-0.666|100.945|7
Kab. Sikka|-8.617|122.208|8
Kab. Simalungun|2.965|98.862|7|1
Kab. Simeulue|2.461|96.38|7
Kota Singkawang|0.905|108.977|7
Kab. Sinjai|-5.12|120.235|8
Kab. Sintang|0.079|111.495|7
Kab. Situbondo|-7.707|114.002|7
Kab. Sleman|-7.717|110.356|7
Kab. Solok|-0.952|100.621|7|1
Kota Solok|-0.799|100.653|7
Kab. Solok Selatan|-1.556|101.24|7|1
Kab. Soppeng|-4.364|119.898|8
Kab. Sorong|-0.988|131.366|9
Kota Sorong|-0.881|131.288|9
Kab. Sorong Selatan|-1.475|132.086|9
Kab. Sragen|-7.426|111.023|7
Kab. Subang|-6.571|107.762|7
Kota Subulussalam|2.671|97.993|7
Kab. Sukabumi|-6.989|106.55|7
Kota Sukabumi|-6.918|106.932|7|1
Kab. Sukamara|-2.761|111.177|7
Kab. Sukoharjo|-7.665|110.836|7
Kab. Sumba Barat|-9.647|119.394|8
Kab. Sumba Barat Daya|-9.392|119.181|8
Kab. Sumba Tengah|-9.623|119.6|8
Kab. Sumba Timur|-9.661|120.261|8
Kab. Sumbawa|-8.49|117.42|8
Kab. Sumbawa Barat|-8.754|116.854|8
Kab. Sumedang|-6.861|107.921|7
Kab. Sumenep|-7.014|113.864|7
Kota Sungai Penuh|-2.071|101.396|7|1
Kab. Supiori|-0.731|135.733|9
Kota Surabaya|-7.259|112.747|7
Kota Surakarta|-7.569|110.829|7
Kab. Tabalong|-2.164|115.382|8
Kab. Tabanan|-8.539|115.131|8
Kab. Takalar|-5.425|119.441|8
Kab. Tambrauw|-0.497|132.088|9
Kab. Tana Tidung|3.602|116.903|8
Kab. Tana Toraja|-3.087|119.857|8|1
Kab. Tanah Bumbu|-3.483|115.947|8
Kab. Tanah Datar|-0.474|100.623|7
Kab. Tanah Laut|-3.799|114.783|8
Kab. Tangerang|-6.27|106.484|7
Kota Tangerang|-6.164|106.641|7
Kota Tangerang Selatan|-6.322|106.708|7
Kab. Tanggamus|-5.481|104.682|7
Kab. Tanjung Jabung Barat|-0.827|103.461|7
Kab. Tanjung Jabung Timur|-1.206|103.79|7
Kota Tanjung Pinang|0.965|104.441|7
Kota Tanjungbalai|2.948|99.767|7
Kab. Tapanuli Selatan|1.52|99.303|7
Kab. Tapanuli Tengah|1.685|98.828|7
Kab. Tapanuli Utara|2.022|98.962|7|1
Kab. Tapin|-2.932|115.163|8
Kota Tarakan|3.314|117.605|8
Kab. Tasikmalaya|-7.361|108.113|7
Kota Tasikmalaya|-7.316|108.197|7
Kota Tebing Tinggi|3.328|99.166|7
Kab. Tebo|-1.466|102.358|7
Kab. Tegal|-6.995|109.128|7
Kota Tegal|-6.87|109.137|7
Kab. Teluk Bintuni|-2.035|133.732|9
Kab. Teluk Wondama|-2.828|134.536|9
Kab. Temanggung|-7.315|110.182|7|1
Kota Ternate|0.786|127.388|9
Kota Tidore Kepulauan|0.672|127.447|9
Kab. Timor Tengah Selatan|-9.852|124.266|8|1
Kab. Timor Tengah Utara|-9.457|124.475|8
Kab. Toba|2.332|99.051|7|1
Kab. Tojo Una Una|-0.915|121.589|8
Kab. Toli-Toli|1.018|120.798|8
Kab. Tolikara|-3.682|138.473|9|1
Kota Tomohon|1.315|124.827|8|1
Kab. Toraja Utara|-2.974|119.895|8|1
Kab. Trenggalek|-8.048|111.709|7
Kota Tual|-5.635|132.752|9
Kab. Tuban|-6.896|112.065|7
Kab. Tulang Bawang|-4.495|105.22|7
Kab. Tulang Bawang Barat|-4.499|105.12|7
Kab. Tulungagung|-8.064|111.901|7
Kab. Wajo|-4.112|120.027|8
Kab. Wakatobi|-5.328|123.539|8
Kab. Waropen|-2.241|136.379|9
Kab. Way Kanan|-4.506|104.511|7
Kab. Wonogiri|-7.815|110.926|7
Kab. Wonosobo|-7.358|109.905|7|1
Kab. Yahukimo|-4.887|139.521|9|1
Kab. Yalimo|-3.779|139.383|9|1
Kota Yogyakarta|-7.8|110.391|7`;
export const KOTA = DATA.split("\n").map((b) => { const [nama, lat, lon, tz, tinggi] = b.split("|"); return { nama, lat: +lat, lon: +lon, tz: +tz, tinggi: +(tinggi ?? 0) }; });
