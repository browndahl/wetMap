using System.Text.Json;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using Microsoft.Extensions.Options;

namespace WetMap.Api.Infrastructure;

public sealed class FramesHealthCheck(IOptions<StorageOptions> options) : IHealthCheck
{
    public async Task<HealthCheckResult> CheckHealthAsync(HealthCheckContext context, CancellationToken cancellationToken = default)
    {
        var file = new FileInfo(Path.Combine(options.Value.FramesDirectory, "frames.json"));
        if (!file.Exists)
            return HealthCheckResult.Degraded("No frames manifest; API remains available.");
        try
        {
            await using var stream = file.OpenRead();
            using var document = await JsonDocument.ParseAsync(stream, cancellationToken: cancellationToken);
            var root = document.RootElement;
            if (root.ValueKind != JsonValueKind.Object ||
                !root.TryGetProperty("frames", out var frames) ||
                frames.ValueKind != JsonValueKind.Array || frames.GetArrayLength() == 0)
                return HealthCheckResult.Degraded("No usable radar observations.");

            var latest = DateTimeOffset.MinValue;
            foreach (var frame in frames.EnumerateArray())
            {
                if (frame.ValueKind != JsonValueKind.Object ||
                    !frame.TryGetProperty("observedAt", out var timestamp) ||
                    timestamp.ValueKind != JsonValueKind.String ||
                    !timestamp.TryGetDateTimeOffset(out var observedAt) ||
                    observedAt.Offset != TimeSpan.Zero ||
                    !(timestamp.GetString()!.EndsWith("Z", StringComparison.Ordinal) ||
                      timestamp.GetString()!.EndsWith("+00:00", StringComparison.Ordinal)))
                    return HealthCheckResult.Degraded("Invalid radar observation timestamp.");
                if (observedAt > latest) latest = observedAt;
            }

            // Rewriting the manifest is an ingestion heartbeat, not a new measurement.
            var age = DateTimeOffset.UtcNow - latest;
            if (age < TimeSpan.FromMinutes(-2))
                return HealthCheckResult.Degraded("Radar observation is in the future.");
            return age > TimeSpan.FromMinutes(20)
                ? HealthCheckResult.Degraded($"Radar observation is stale ({age.TotalMinutes:F0} minutes).")
                : HealthCheckResult.Healthy();
        }
        catch (Exception error) when (error is JsonException or IOException or UnauthorizedAccessException)
        {
            return HealthCheckResult.Degraded("Radar manifest is unavailable or invalid.");
        }
    }
}
