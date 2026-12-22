# Spike state (20 Dec 2026)

- Deployed on testnet, v0.8.0 contracts: verifier CBVXXHQ3XEA7774T7O46GHNKUWFIWRZOMVUO63IWKAEXALXTJABDVVOU (6 VKs), auditor CBUL5WWJA5D6MJF3RQ4C766NLEEFB2UUD3A4IUV3NGGOVYBTITNL5ARB, factory CD3YT4CZQRTLMGHA2MEPH3EWEK4O32AVJDMTGAPIF3BDSBFZFQBBYSY4, underlying SAC CA6RVRVJTOVTHY5W3ZGUSKLCMRDTEOYJBZC5SYKPELY4P6ABQQJ5AFDX (asset CONF:GCVTZU2GHEE4ZZOE3NBSNPZ3QJZGWIWIY4RNUSQSUG7VOS6TIGZ2ZJQT).
- Predicted allowlist CCS2UKHSKTZE3KQBEGE7ZZ4WGWNNUMLDHKLK7M2EHBZ3PRQGXQIXCD7Q, token CANZCQDTHTRJ62W4YZCJH3DXDLNCZ3CGZOT544HKYQOHFFV4OD6CHTM3.
- Stopped mid `deploy_allowlist_and_token`; rerun deploy2.sh (it resumes, skips existing aliases).
- Working source tree: ~/.hermes/cache/scratch/oz (stellar-contracts at tag v0.8.0, holder/ node project with SDK pinned commit aad1706).
- Holder flow: register alice+bob, deposit 100 CONF, merge, transfer 25 to bob, withdraw. Earlier failure 3506 (InvalidProof) was a VK mismatch between OZ main and SDK circuits; fixed by checking out v0.8.0.
- stellar-cli 30.1.0 at ~/.local/bin. Use --source-account (not --source) and always pass it, even for view calls.
- Never print keys; stellar keys secret <name> used inside scripts only.
