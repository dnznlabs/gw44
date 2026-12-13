# Blind tree — 2026-12-13

The legs ran outside the repository, in a tree holding only the scoped files. The commit
below is that tree's own, not this project's, so the hashes are what tie the run to the
source that was read. See `../README.md` § Running blind.

```
review commit     144ab1279e483e78295cabafcffc1454f8979d74
blind commit      6f1d811d928889402d1d11046737e045ed8f1852
```

## In the repository, at the review commit

```
bca93dfab81fbcb4e6a4219caa17dd5382c6470c3ad7c71429e3cbd2e5055aee  src/core/abi.ts
0d9d18656dc2c59b48d3f1d739f6aad4a762c02478df046dece26a84e5aeadd6  src/core/errors.ts
c830de3e0767a9bae7234afb795b0c64b98ef7a5499fe815cedd50f940105246  src/core/gateway.ts
8faaf5e3ef72426e5a88ef61e92e1d91a02f427617a66864ac5ae3119df2e8d7  src/core/recipe.ts
80d8bec647469ecaf89b37f8b229a716e1392fb5dcd907fdef2cc5b7f05f2e45  src/core/ports.ts
f78626dffb83facce869507582fe2199c1d596ed89e7fd245beb65738bb8ccfa  src/core/resolve.ts
872049280291b2f9cbc2a83bbd004da53ac220e2d66086621d88ca22f0906ace  src/core/target.ts
b36457e551fa5a92585a0fefcc9d52be0a572e4ebbf43ea056c59d237bc83569  src/adapters/rpc/chains.ts
d2d3aa52263cc6537eb8463c3920805450aacab05d25eaae4b497db5825a4719  src/adapters/rpc/fetch.ts
22feeaff61acc6f0eebc4f8f683ac19b350cc0787836a8c01d5101973a851687  src/adapters/rpc/memory.ts
338737e5ad40c795fa6e0ce1485c92254f48e887565d7b7f26d221a55c4059fe  src/adapters/sw/boot.ts
b9c61ca8a9029e50a146ce3ff3854030637f2cdfadaf720e8a8d333af065ab0e  src/adapters/sw/config.ts
b9efad07efacd89997ccf7ec1197bf1afb904187f9a369760d0e38317e280dc3  src/adapters/sw/fallback.ts
0c2e905663f6bc6b28012905461230fc4a5e0d4660c38ba126ab08d882f1fef0  src/adapters/sw/shell.html
bb1f061138660761e8e6874862843f04b893824ec4771a9eadd79f1dadbf9444  src/adapters/sw/sw.ts
64c05523127f3f48c60b21eb04e2ef7cde3138d2b85376d0971d229f42eda0af  tools/build.ts
cf34e1b793da8815f29cdd9cbe22284cda021541b5eee4d44d5cd49db4662083  tools/inline.ts
```

## In the blind tree

```
bca93dfab81fbcb4e6a4219caa17dd5382c6470c3ad7c71429e3cbd2e5055aee  src/core/abi.ts
0d9d18656dc2c59b48d3f1d739f6aad4a762c02478df046dece26a84e5aeadd6  src/core/errors.ts
c830de3e0767a9bae7234afb795b0c64b98ef7a5499fe815cedd50f940105246  src/core/gateway.ts
8faaf5e3ef72426e5a88ef61e92e1d91a02f427617a66864ac5ae3119df2e8d7  src/core/recipe.ts
80d8bec647469ecaf89b37f8b229a716e1392fb5dcd907fdef2cc5b7f05f2e45  src/core/ports.ts
f78626dffb83facce869507582fe2199c1d596ed89e7fd245beb65738bb8ccfa  src/core/resolve.ts
872049280291b2f9cbc2a83bbd004da53ac220e2d66086621d88ca22f0906ace  src/core/target.ts
b36457e551fa5a92585a0fefcc9d52be0a572e4ebbf43ea056c59d237bc83569  src/adapters/rpc/chains.ts
d2d3aa52263cc6537eb8463c3920805450aacab05d25eaae4b497db5825a4719  src/adapters/rpc/fetch.ts
22feeaff61acc6f0eebc4f8f683ac19b350cc0787836a8c01d5101973a851687  src/adapters/rpc/memory.ts
338737e5ad40c795fa6e0ce1485c92254f48e887565d7b7f26d221a55c4059fe  src/adapters/sw/boot.ts
b9c61ca8a9029e50a146ce3ff3854030637f2cdfadaf720e8a8d333af065ab0e  src/adapters/sw/config.ts
b9efad07efacd89997ccf7ec1197bf1afb904187f9a369760d0e38317e280dc3  src/adapters/sw/fallback.ts
0c2e905663f6bc6b28012905461230fc4a5e0d4660c38ba126ab08d882f1fef0  src/adapters/sw/shell.html
bb1f061138660761e8e6874862843f04b893824ec4771a9eadd79f1dadbf9444  src/adapters/sw/sw.ts
64c05523127f3f48c60b21eb04e2ef7cde3138d2b85376d0971d229f42eda0af  tools/build.ts
cf34e1b793da8815f29cdd9cbe22284cda021541b5eee4d44d5cd49db4662083  tools/inline.ts
```
