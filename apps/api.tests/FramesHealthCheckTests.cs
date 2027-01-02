using System.Text.Json;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using Microsoft.Extensions.Options;
using WetMap.Api.Infrastructure;
using Xunit;

namespace WetMap.Api.Tests;

public sealed class FramesHealthCheckTests : IDisposable
{
    private readonly string _directory = Path.Combine(Path.GetTempPath(), $"wetmap-health-{Guid.NewGuid():N}");

    [Theory]
    [InlineData(5, 0, HealthStatus.Healthy)]
    [InlineData(60, 0, HealthStatus.Degraded)]
    [InlineData(5, 120, HealthStatus.Healthy)]
    [InlineData(-10, 0, HealthStatus.Degraded)]
    public async Task UsesObservationAgeInsteadOfFileModificationTime(int observationMinutes, int fileMinutes, HealthStatus expected)
    {
        var json = JsonSerializer.Serialize(new
        {
            generatedAt = DateTimeOffset.UtcNow,
            frames = new[] { new { observedAt = DateTimeOffset.UtcNow.AddMinutes(-observationMinutes) } }
        });
        var path = await WriteManifest(json);
        File.SetLastWriteTimeUtc(path, DateTime.UtcNow.AddMinutes(-fileMinutes));

        Assert.Equal(expected, (await Check()).Status);
    }

    [Theory]
    [InlineData("{")]
    [InlineData("null")]
    [InlineData("{}")]
    [InlineData("{\"frames\":[]}")]
    [InlineData("{\"frames\":null}")]
    [InlineData("{\"frames\":[null]}")]
    [InlineData("{\"frames\":[{}]}")]
    [InlineData("{\"frames\":[{\"observedAt\":\"invalid\"}]}")]
    public async Task InvalidManifestCannotReportReady(string json)
    {
        await WriteManifest(json);
        Assert.Equal(HealthStatus.Degraded, (await Check()).Status);
    }

    [Fact]
    public async Task MissingManifestStaysDegraded() =>
        Assert.Equal(HealthStatus.Degraded, (await Check()).Status);

    [Fact]
    public async Task TimestampWithoutExplicitUtcIsRejected()
    {
        await WriteManifest(JsonSerializer.Serialize(new
        {
            frames = new[] { new { observedAt = DateTime.UtcNow.ToString("yyyy-MM-ddTHH:mm:ss") } }
        }));
        Assert.Equal(HealthStatus.Degraded, (await Check()).Status);
    }

    private async Task<string> WriteManifest(string json)
    {
        Directory.CreateDirectory(_directory);
        var path = Path.Combine(_directory, "frames.json");
        await File.WriteAllTextAsync(path, json, TestContext.Current.CancellationToken);
        return path;
    }

    private Task<HealthCheckResult> Check() =>
        new FramesHealthCheck(Options.Create(new StorageOptions { FramesDirectory = _directory }))
            .CheckHealthAsync(new HealthCheckContext(), TestContext.Current.CancellationToken);

    public void Dispose()
    {
        if (Directory.Exists(_directory)) Directory.Delete(_directory, recursive: true);
    }
}
