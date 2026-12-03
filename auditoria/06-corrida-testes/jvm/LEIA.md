# Simulador da corrida (JVM)

Roda o `RunService.java` **real** num Java comum, com stubs mínimos do Android (`stubs/`). A única troca no código é mecânica:
`System.currentTimeMillis()` vira `SimClock.now()` (o `run.sh` faz isso com `sed`), para simular 30 min em segundos.
`Location.distanceTo` usa o mesmo algoritmo do AOSP (Vincenty no WGS84).

```bash
# antes: git show 0da1284:projeto/android/src/br/higo/ficha/RunService.java > /tmp/RunService_antes.java
SEEDS=20 ./run.sh /tmp/RunService_antes.java ../saidas/jvm_antes.txt
SEEDS=20 ./run.sh ../../../projeto/android/src/br/higo/ficha/RunService.java ../saidas/jvm_depois.txt
JOPT="-Donly=F,G, -Dela=0.1 -Delh=5" SEEDS=10 ./run.sh <arquivo> /dev/null   # só alguns cenários, outra suavização
```

Modelo de ruído (premissa, não medição de celular): erro de posição lento de ±4 m (correlação de ~60 s) mais tremida de 0,7 m
entre pontos; velocidade do GPS com ±0,15 m/s; altitude com erro lento de ±6 m mais 1,5 m de tremida. 1 ponto por segundo.
