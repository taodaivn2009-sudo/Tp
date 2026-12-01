package com.simpletpahome.mixin;

import com.simpletpahome.SimpleTPAHome;
import net.minecraft.server.PlayerManager;
import net.minecraft.server.entity.living.player.ServerPlayerEntity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(PlayerManager.class)
public abstract class PlayerManagerMixin {

    @Inject(method = "add", at = @At("TAIL"))
    private void simpletpahome$onPlayerJoin(ServerPlayerEntity player, CallbackInfo ci) {
        SimpleTPAHome mod = SimpleTPAHome.getInstance();
        if (mod != null && player != null) {
            mod.onPlayerJoin(player);
        }
    }

    @Inject(method = "remove", at = @At("HEAD"))
    private void simpletpahome$onPlayerDisconnect(ServerPlayerEntity player, CallbackInfo ci) {
        SimpleTPAHome mod = SimpleTPAHome.getInstance();
        if (mod != null && player != null) {
            mod.onPlayerDisconnect(player);
        }
    }
}
